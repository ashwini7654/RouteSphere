'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, ShieldCheck } from 'lucide-react';
import {
  ROLE_DEFAULT_ROUTE,
  SEEDED_DEMO_ACCOUNTS,
  useAuth,
} from '@/lib/auth-context';
import { loginSchema, USER_ROLE_LABELS } from '@/lib/schemas';

export default function LoginPage() {
  const router = useRouter();
  const { loginWithCredentials } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const parsed = loginSchema.safeParse({ email, password });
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
    setSubmitting(true);
    try {
      const user = await loginWithCredentials(parsed.data);
      router.push(ROLE_DEFAULT_ROUTE[user.role]);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in with those credentials.'
      );
    } finally {
      setSubmitting(false);
    }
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
          Your account automatically routes you to your assigned role workspace.
        </p>

        {authError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {authError}
          </div>
        )}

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
              placeholder="customer@routesphere.local"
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

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick-fill demo accounts
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SEEDED_DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.id}
                type="button"
                onClick={() => {
                  setEmail(acct.email);
                  setPassword('Password123!');
                  setErrors({});
                  setAuthError(null);
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                {USER_ROLE_LABELS[acct.role]}
              </button>
            ))}
          </div>
        </div>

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
