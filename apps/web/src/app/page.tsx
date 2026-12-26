import { UserRole } from '@routesphere/shared';

export default function HomePage() {
  const roles = Object.values(UserRole);

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
          Monorepo Scaffold Ready
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
          RouteSphere
        </h1>
        <p className="mt-2 text-slate-600">
          Fleet, Shipment, Dispatch &amp; Real-Time Delivery Tracking Platform.
        </p>

        <div className="mt-6 border-t border-slate-100 pt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Supported Platform Roles
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {roles.map((role) => (
              <span
                key={role}
                className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-mono text-slate-700"
              >
                {role}
              </span>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
