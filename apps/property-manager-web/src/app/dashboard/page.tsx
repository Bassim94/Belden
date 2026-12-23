'use client';

import { useEffect, useState } from 'react';
import { Card, PageHeader, StatusBadge } from '@belden/ui-web';
import { ConsoleShell } from '@/components/ConsoleShell';
import { apiClient } from '@/lib/api';

interface Principal {
  userId: string;
  organizationId: string | null;
  roles: Array<{ roleKey: string; scopeType: string }>;
  permissions: string[];
}

export default function DashboardPage() {
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .get<Principal>('/auth/me')
      .then(setPrincipal)
      .catch(() => setError('Could not load your session — please sign in again'));
  }, []);

  return (
    <ConsoleShell>
      <PageHeader title="Dashboard" description="Your account and access within this organization." />
      {error && <p className="text-sm text-red-600">{error}</p>}

      {principal && (
        <Card className="p-6">
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">Signed in as</p>
          <p className="mb-4 font-mono text-sm">{principal.userId}</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {principal.roles.map((r) => (
              <StatusBadge key={r.roleKey} label={r.roleKey} tone="info" />
            ))}
          </div>
          <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">Permissions ({principal.permissions.length})</p>
          <div className="flex flex-wrap gap-1.5">
            {principal.permissions.map((p) => (
              <StatusBadge key={p} label={p} tone="neutral" />
            ))}
          </div>
        </Card>
      )}
    </ConsoleShell>
  );
}
