import Link from 'next/link';
import { Compass, Package, PackageCheck, Truck, Warehouse } from 'lucide-react';
import { UserRole } from '@routesphere/shared';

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
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3.5">
          <img
            src="/routesphere-logo.png"
            alt="RouteSphere logo"
            className="h-12 w-12 rounded-xl object-cover shadow-sm"
          />
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            RouteSphere
          </h1>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Unified logistics command center for dispatchers, delivery agents, warehouse operators,
          customers, and fleet administrators. Sign in to open your role-specific workspace.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/dispatch"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Open Dispatch Console
          </Link>
          <Link
            href="/track"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Track a Shipment
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Sign In / Switch Account
          </Link>
        </div>
      </section>

      <section aria-label="Role Workspaces" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WORKSPACES.map((ws) => {
          const Icon = ws.icon;
          return (
            <Link
              key={ws.href}
              href={ws.href}
              className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700 group-hover:bg-sky-600 group-hover:text-white">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                  {ws.role}
                </span>
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">{ws.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{ws.description}</p>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
