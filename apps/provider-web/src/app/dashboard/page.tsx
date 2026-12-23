'use client';

import Link from 'next/link';
import { Card, PageHeader } from '@belden/ui-web';
import { ConsoleShell } from '@/components/ConsoleShell';

export default function DashboardPage() {
  return (
    <ConsoleShell>
      <PageHeader title="Welcome" description="Pick a module to get started." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link href="/quotation-requests">
          <Card className="p-5 transition-shadow hover:shadow-md">
            <p className="font-medium text-gray-900 dark:text-gray-50">Quotation Requests</p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Respond to invitations and submit quotations.
            </p>
          </Card>
        </Link>
      </div>
    </ConsoleShell>
  );
}
