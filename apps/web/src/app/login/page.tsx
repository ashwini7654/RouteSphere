'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, ShieldCheck } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { ROLE_DEFAULT_ROUTE, useAuth } from '@/lib/auth-context';
import {
  loginSchema,
  USER_ROLE_LABELS,
  USER_ROLE_VALUES,
} from '@/lib/schemas';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.DISPATCHER);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email, password, role });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const displayName = parsed.data.email.split('@')[0] || 'RouteSphere User';
    login({
      name: displayName,
      email: parsed.data.email,
      role: parsed.data.role,
    });
    router.push(ROLE_DEFAULT_ROUTE[parsed.data.role]);
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-2 text-sky-700">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            RouteSphere Auth
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Sign in to RouteSphere</h1>
        <p className="mt-1 text-sm text-slate-600">
          Select your operational role to enter your authorized workspace.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="dispatcher@routesphere.local"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {errors.email && (
              <p id="login-email-error" role="alert" className="mt-1 text-xs text-rose-600">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {errors.password && (
              <p id="login-password-error" role="alert" className="mt-1 text-xs text-rose-600">
                {errors.password}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="login-role" className="block text-sm font-medium text-slate-700">
              Role
            </label>
            <select
              id="login-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            >
              {USER_ROLE_VALUES.map((r) => (
                <option key={r} value={r}>
                  {USER_ROLE_LABELS[r]} ({r})
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Sign In
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-600">
          Need an account?{' '}
          <Link href="/signup" className="font-semibold text-sky-700 hover:underline">
            Create a RouteSphere account
          </Link>
        </p>
      </section>
    </div>
  );
}
