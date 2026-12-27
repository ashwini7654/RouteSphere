'use client';

import Link from 'next/link';
import { Compass, LogIn, MapPin, Package, PackageCheck, Truck, UserPlus, Warehouse } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { ROLE_DEFAULT_ROUTE, useAuth } from '@/lib/auth-context';

const WORKSPACES = [
  {
    href: '/customer',
    title: 'Customer Deliveries',
    role: UserRole.CUSTOMER,
    description: 'My shipments, privacy-safe zone route map, delivery partner card, and timeline.',
    icon: Package,
  },
  {
    href: '/dispatch',
    title: 'Dispatcher Console',
    role: UserRole.DISPATCHER,
    description: 'Live GPS marker map, active shipments, route status, and search filters.',
    icon: Compass,
  },
  {
    href: '/driver',
    title: 'Delivery Agent Tasks',
    role: UserRole.DRIVER,
    description: 'Shift KPIs, mini route map, stop progression, and proof-of-delivery capture.',
    icon: PackageCheck,
  },
  {
    href: '/warehouse',
    title: 'Warehouse Operations',
    role: UserRole.WAREHOUSE_OPERATOR,
    description: 'Inbound/outbound dock queue, staging status, and shipment inspection checks.',
    icon: Warehouse,
  },
  {
    href: '/fleet',
    title: 'Fleet Administration',
    role: UserRole.FLEET_ADMIN,
    description: 'Vehicles, assigned drivers, maintenance schedules, and load capacity indicators.',
    icon: Truck,
  },
];

export default function HomePage() {
  const { user } = useAuth();
  const workspaceHref = user ? ROLE_DEFAULT_ROUTE[user.role] : '/login';

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3.5">
          <img
            src="/routesphere-logo.png"
            alt="RouteSphere logo"
            className="h-12 w-12 rounded-xl object-cover shadow-sm"
          />
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              RouteSphere
            </h1>
            <p className="text-xs font-medium text-sky-700">
              Fleet, Shipment, Dispatch &amp; Real-Time Delivery Tracking Platform
            </p>
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-sm text-slate-600">
          Unified logistics command center for dispatchers, delivery agents, warehouse operators,
          customers, and fleet administrators. Sign in to access your role-specific workspace, or
          track an active shipment directly.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {user ? (
            <Link
              href={workspaceHref}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Open My Workspace
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Sign In
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Create Account
              </Link>
            </>
          )}
          <Link
            href="/track"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            Track a Shipment
          </Link>
        </div>
      </section>

      <section aria-label="Role Workspaces" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WORKSPACES.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={user ? item.href : '/login'}
              className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-300 hover:shadow"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700 group-hover:bg-sky-100">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{item.title}</h2>
                  <span className="text-xs font-medium text-slate-500">{item.role}</span>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600">{item.description}</p>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
