'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bot,
  Compass,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Package,
  PackageCheck,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { canAccessRoute, useAuth } from '@/lib/auth-context';
import { USER_ROLE_LABELS } from '@/lib/schemas';
import { AiAssistantDrawer } from '@/components/ai-assistant-drawer';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/customer', label: 'My Deliveries', icon: Package },
  { href: '/dispatch', label: 'Dispatch', icon: Compass },
  { href: '/driver', label: 'Delivery Tasks', icon: PackageCheck },
  { href: '/warehouse', label: 'Warehouse', icon: Warehouse },
  { href: '/track', label: 'Track Lookup', icon: MapPin },
  { href: '/fleet', label: 'Fleet Admin', icon: Truck },
];

export const OPEN_AI_EVENT = 'routesphere:open-ai';

export function openAiAssistantWithPrompt(prompt: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_AI_EVENT, { detail: { prompt } }));
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [prefilledPrompt, setPrefilledPrompt] = useState<string | null>(null);

  const activeRole = user?.role ?? UserRole.CUSTOMER;

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{ prompt?: string }>;
      if (custom.detail?.prompt) {
        setPrefilledPrompt(custom.detail.prompt);
      }
      setAiOpen(true);
    };
    window.addEventListener(OPEN_AI_EVENT, handler);
    return () => window.removeEventListener(OPEN_AI_EVENT, handler);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sky-400">
                <Truck className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                RouteSphere
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {user && (
              <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
                <span className="text-xs font-medium text-slate-800">{user.name}</span>
                <span className="rounded bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                  {USER_ROLE_LABELS[user.role]}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setPrefilledPrompt(null);
                setAiOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <Bot className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>AI Assistant</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Mobile Sidebar Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-label="Sidebar">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            <nav className="relative z-10 flex w-64 flex-col bg-white p-4 shadow-xl">
              <div className="flex items-center justify-between pb-4">
                <span className="text-sm font-semibold text-slate-900">Workspace</span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <NavList
                pathname={pathname}
                activeRole={activeRole}
                isAuthenticated={Boolean(user)}
                onNavigate={() => setSidebarOpen(false)}
              />
            </nav>
          </div>
        )}

        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-4 lg:block">
          <nav aria-label="Primary Navigation">
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {USER_ROLE_LABELS[activeRole]} Menu
            </p>
            <NavList
              pathname={pathname}
              activeRole={activeRole}
              isAuthenticated={Boolean(user)}
            />
          </nav>

          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <p className="font-semibold text-slate-800">
              {user ? user.name : 'Guest Session'}
            </p>
            <p className="mt-0.5 truncate text-slate-500">
              {user ? user.email : 'Sign in for role access'}
            </p>
            <div className="mt-2 flex items-center justify-between">
              <span className="inline-block rounded bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-800">
                {USER_ROLE_LABELS[activeRole]}
              </span>
              {user && (
                <span className="font-mono text-[10px] text-slate-400">{user.id}</span>
              )}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500">
        <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
          <p>
            RouteSphere &bull; Fleet, Shipment, Dispatch &amp; Real-Time Delivery Tracking Platform
          </p>
          <div className="flex items-center gap-4">
            <Link href="/track" className="hover:text-slate-800">
              Track Shipment
            </Link>
            <Link href="/login" className="hover:text-slate-800">
              Sign In
            </Link>
            <Link href="/signup" className="hover:text-slate-800">
              Create Account
            </Link>
          </div>
        </div>
      </footer>

      <AiAssistantDrawer
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        userRole={activeRole}
        prefilledPrompt={prefilledPrompt}
      />
    </div>
  );
}

function NavList({
  pathname,
  activeRole,
  isAuthenticated,
  onNavigate,
}: {
  pathname: string;
  activeRole: UserRole;
  isAuthenticated: boolean;
  onNavigate?: () => void;
}) {
  const visibleItems = NAV_ITEMS.filter((item) =>
    isAuthenticated ? canAccessRoute(activeRole, item.href) : item.href === '/track'
  );

  return (
    <ul className="space-y-1">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
