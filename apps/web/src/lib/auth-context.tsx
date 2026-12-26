'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { UserRole } from '@routesphere/shared';

export interface AuthUser {
  name: string;
  email: string;
  role: UserRole;
}

export const ROLE_DEFAULT_ROUTE: Record<UserRole, string> = {
  [UserRole.DISPATCHER]: '/dispatch',
  [UserRole.DRIVER]: '/driver',
  [UserRole.WAREHOUSE_OPERATOR]: '/warehouse',
  [UserRole.CUSTOMER]: '/track',
  [UserRole.FLEET_ADMIN]: '/fleet',
};

export const ROLE_ALLOWED_ROUTES: Record<UserRole, string[]> = {
  [UserRole.DISPATCHER]: ['/dispatch', '/track', '/fleet'],
  [UserRole.DRIVER]: ['/driver', '/track'],
  [UserRole.WAREHOUSE_OPERATOR]: ['/warehouse', '/track'],
  [UserRole.CUSTOMER]: ['/track'],
  [UserRole.FLEET_ADMIN]: ['/fleet', '/dispatch', '/warehouse', '/driver', '/track'],
};

export function canAccessRoute(role: UserRole | undefined, pathname: string): boolean {
  if (!role) return pathname === '/track' || pathname === '/login' || pathname === '/signup';
  const allowed = ROLE_ALLOWED_ROUTES[role] ?? [];
  return allowed.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

interface AuthContextValue {
  user: AuthUser | null;
  isHydrated: boolean;
  login: (user: AuthUser) => void;
  signup: (user: AuthUser) => void;
  logout: () => void;
  switchRole: (role: UserRole) => void;
}

const STORAGE_KEY = 'routesphere_auth_session';

const DEFAULT_DEMO_USER: AuthUser = {
  name: 'Alex Morgan',
  email: 'alex.morgan@routesphere.local',
  role: UserRole.DISPATCHER,
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(DEFAULT_DEMO_USER);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthUser;
        if (parsed && parsed.email && parsed.role) {
          setUser(parsed);
        }
      }
    } catch {
      // Ignore malformed storage and keep default demo session
    } finally {
      setIsHydrated(true);
    }
  }, []);

  const persistUser = (nextUser: AuthUser | null) => {
    setUser(nextUser);
    try {
      if (nextUser) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isHydrated,
      login: (nextUser) => persistUser(nextUser),
      signup: (nextUser) => persistUser(nextUser),
      logout: () => persistUser(null),
      switchRole: (role) => {
        const base = user ?? DEFAULT_DEMO_USER;
        persistUser({ ...base, role });
      },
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
