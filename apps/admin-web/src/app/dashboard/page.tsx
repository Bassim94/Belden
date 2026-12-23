'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { StatusBadge } from '@belden/ui-web';
import { useLocale } from '@/lib/locale-provider';
import { apiClient, clearAccessToken, getStoredAccessToken } from '@/lib/api';

interface Principal {
  userId: string;
  organizationId: string | null;
  roles: Array<{ roleKey: string; scopeType: string }>;
  permissions: string[];
}

/**
 * Minimal proof-of-pattern dashboard: confirms the token issued by /auth/login/password
 * authorizes a real API call and renders the resolved principal. Full dashboards (brief §17)
 * land in Phase 7 once Requests/Quotations/Work Orders (Phase 3-5) exist to report on.
 */
export default function DashboardPage() {
  const router = useRouter();
  const { t } = useLocale();
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredAccessToken()) {
      router.push('/login');
      return;
    }
    apiClient
      .get<Principal>('/auth/me')
      .then(setPrincipal)
      .catch(() => setError('Could not load your session — please sign in again'));
  }, [router]);

  const signOut = (): void => {
    clearAccessToken();
    router.push('/login');
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t('common.appName')} — Ops Console</h1>
        <button onClick={signOut} className="text-sm text-brand-600 hover:underline">
          Sign out
        </button>
      </div>

      <Link
        href="/requests"
        className="mb-6 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        Maintenance Requests →
      </Link>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {principal && (
        <div className="rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
          <p className="mb-3 text-sm text-gray-500">Signed in as</p>
          <p className="mb-4 font-mono text-sm">{principal.userId}</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {principal.roles.map((r) => (
              <StatusBadge key={r.roleKey} label={r.roleKey} tone="info" />
            ))}
          </div>
          <p className="mb-2 text-sm text-gray-500">Permissions ({principal.permissions.length})</p>
          <div className="flex flex-wrap gap-1.5">
            {principal.permissions.map((p) => (
              <StatusBadge key={p} label={p} tone="neutral" />
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
