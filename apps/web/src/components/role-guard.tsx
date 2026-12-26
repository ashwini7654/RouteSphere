'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { canAccessRoute, ROLE_DEFAULT_ROUTE, useAuth } from '@/lib/auth-context';
import { USER_ROLE_LABELS } from '@/lib/schemas';

interface RoleGuardProps {
  pathname: string;
  requiredRoles: UserRole[];
  children: React.ReactNode;
}

export function RoleGuard({ pathname, requiredRoles, children }: RoleGuardProps) {
  const { user } = useAuth();

  if (!user) {
    return (
      <section
        aria-label="Authentication required"
        className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-amber-50 p-6 text-center"
      >
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Sign in required</h2>
        <p className="mt-1 text-sm text-slate-600">
          Please sign in with an authorized RouteSphere role to view this workspace.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-flex items-center rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
        >
          Go to Sign In
        </Link>
      </section>
    );
  }

  if (!canAccessRoute(user.role, pathname)) {
    const defaultHref = ROLE_DEFAULT_ROUTE[user.role];
    return (
      <section
        role="alert"
        aria-label="Role access restricted"
        className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-rose-50 p-6 text-center"
      >
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">
          Access Restricted for {USER_ROLE_LABELS[user.role]}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          This view requires one of the following roles:{' '}
          <span className="font-mono text-xs">{requiredRoles.join(', ')}</span>.
        </p>
        <Link
          href={defaultHref}
          className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Return to {USER_ROLE_LABELS[user.role]} Workspace
        </Link>
      </section>
    );
  }

  return <>{children}</>;
}
