'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { UserRole } from '@routesphere/shared';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accessToken?: string;
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export const ROLE_DEFAULT_ROUTE: Record<UserRole, string> = {
  [UserRole.CUSTOMER]: '/customer',
  [UserRole.DRIVER]: '/driver',
  [UserRole.WAREHOUSE_OPERATOR]: '/warehouse',
  [UserRole.DISPATCHER]: '/dispatch',
  [UserRole.FLEET_ADMIN]: '/fleet',
};

export const ROLE_ALLOWED_ROUTES: Record<UserRole, string[]> = {
  [UserRole.CUSTOMER]: ['/customer', '/track'],
  [UserRole.DRIVER]: ['/driver', '/track'],
  [UserRole.WAREHOUSE_OPERATOR]: ['/warehouse', '/track'],
  [UserRole.DISPATCHER]: ['/dispatch', '/track'],
  [UserRole.FLEET_ADMIN]: [
    '/fleet',
    '/dispatch',
    '/warehouse',
    '/driver',
    '/customer',
    '/track',
  ],
};

export function canAccessRoute(role: UserRole | undefined, pathname: string): boolean {
  if (!role) return pathname === '/track' || pathname === '/login' || pathname === '/signup';
  const allowed = ROLE_ALLOWED_ROUTES[role] ?? [];
  return allowed.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export const SEEDED_DEMO_ACCOUNTS: StoredAccount[] = [
  {
    id: 'USR-004',
    name: 'Jordan Lee',
    email: 'customer@routesphere.local',
    role: UserRole.CUSTOMER,
  },
  {
    id: 'USR-002',
    name: 'Elena Vance',
    email: 'driver@routesphere.local',
    role: UserRole.DRIVER,
  },
  {
    id: 'USR-005',
    name: 'Devon Brooks',
    email: 'warehouse@routesphere.local',
    role: UserRole.WAREHOUSE_OPERATOR,
  },
  {
    id: 'USR-001',
    name: 'Alex Morgan',
    email: 'dispatcher@routesphere.local',
    role: UserRole.DISPATCHER,
  },
  {
    id: 'USR-003',
    name: 'Sam Patel',
    email: 'admin@routesphere.local',
    role: UserRole.FLEET_ADMIN,
  },
];

const SESSION_KEY = 'routesphere_auth_session';
const DIRECTORY_KEY = 'routesphere_users_directory';

function readDirectory(): StoredAccount[] {
  try {
    const raw = window.localStorage.getItem(DIRECTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAccount[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [...SEEDED_DEMO_ACCOUNTS];
}

function writeDirectory(accounts: StoredAccount[]): void {
  try {
    window.localStorage.setItem(DIRECTORY_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage errors
  }
}

interface AuthContextValue {
  user: AuthUser | null;
  isHydrated: boolean;
  loginWithCredentials: (input: { email: string; password: string }) => Promise<AuthUser>;
  registerAccount: (input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEFAULT_DEMO_USER: AuthUser = {
  id: 'USR-001',
  name: 'Alex Morgan',
  email: 'dispatcher@routesphere.local',
  role: UserRole.DISPATCHER,
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(DEFAULT_DEMO_USER);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthUser;
        if (parsed && parsed.email && parsed.role) {
          setUser(parsed);
        }
      }
    } catch {
      // Ignore malformed storage
    } finally {
      setIsHydrated(true);
    }
  }, []);

  const persistSession = (nextUser: AuthUser | null) => {
    setUser(nextUser);
    try {
      if (nextUser) {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const loginWithCredentials = async (input: {
    email: string;
    password: string;
  }): Promise<AuthUser> => {
    const normalizedEmail = input.email.trim().toLowerCase();
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${apiBase}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, password: input.password }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const payload = (await res.json()) as {
          data?: { accessToken?: string; user?: AuthUser };
        };
        if (payload.data?.user) {
          const authUser: AuthUser = {
            ...payload.data.user,
            accessToken: payload.data.accessToken,
          };
          persistSession(authUser);
          return authUser;
        }
      }
    } catch {
      // API offline: fall back to local directory
    }

    const directory = readDirectory();
    const match = directory.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!match) {
      throw new Error(
        'Account not found. Please sign up first or use one of the demo accounts.'
      );
    }

    const authUser: AuthUser = {
      id: match.id,
      name: match.name,
      email: match.email,
      role: match.role,
    };
    persistSession(authUser);
    return authUser;
  };

  const registerAccount = async (input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<AuthUser> => {
    const normalizedEmail = input.email.trim().toLowerCase();
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${apiBase}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: input.name,
          email: normalizedEmail,
          password: input.password,
          role: input.role,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const payload = (await res.json()) as {
          data?: { accessToken?: string; user?: AuthUser };
        };
        if (payload.data?.user) {
          const authUser: AuthUser = {
            ...payload.data.user,
            accessToken: payload.data.accessToken,
          };
          const directory = readDirectory().filter(
            (a) => a.email.toLowerCase() !== normalizedEmail
          );
          directory.push({
            id: authUser.id,
            name: authUser.name,
            email: authUser.email,
            role: authUser.role,
          });
          writeDirectory(directory);
          persistSession(authUser);
          return authUser;
        }
      }
    } catch {
      // API offline: persist locally
    }

    const directory = readDirectory();
    const existing = directory.find((a) => a.email.toLowerCase() === normalizedEmail);
    const created: StoredAccount = {
      id: existing?.id ?? `USR-${Math.floor(100 + Math.random() * 900)}`,
      name: input.name.trim(),
      email: normalizedEmail,
      role: input.role,
    };

    const nextDirectory = [
      ...directory.filter((a) => a.email.toLowerCase() !== normalizedEmail),
      created,
    ];
    writeDirectory(nextDirectory);

    const authUser: AuthUser = {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
    };
    persistSession(authUser);
    return authUser;
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isHydrated,
      loginWithCredentials,
      registerAccount,
      logout: () => persistSession(null),
    }),
    [user, isHydrated]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
