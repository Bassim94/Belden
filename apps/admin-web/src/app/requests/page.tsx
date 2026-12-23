'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, EmptyState, PageHeader, StatusBadge, Table, Tbody, Td, Th, Thead, Tr } from '@belden/ui-web';
import { ApiError } from '@belden/api-client';
import { ConsoleShell } from '@/components/ConsoleShell';
import { apiClient } from '@/lib/api';
import { priorityTone, statusTone } from '@/lib/request-tone';

interface RequestListItem {
  id: string;
  requestNumber: string;
  title: string;
  status: string;
  priority: string;
  source: string;
  createdAt: string;
  building: { name: string } | null;
  unit: { unitNumber: string } | null;
  serviceCategory: { nameEn: string } | null;
}

interface RequestListResponse {
  items: RequestListItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** Phase 3 requests list — the Belden ops console view for triaging incoming tickets. */
export default function RequestsListPage() {
  const router = useRouter();
  const [data, setData] = useState<RequestListResponse | null>(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = (): void => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (search) params.set('search', search);
    apiClient
      .get<RequestListResponse>(`/requests?${params.toString()}`)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.envelope.message : 'Could not load requests'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ConsoleShell>
      <PageHeader title="Maintenance Requests" description="Incoming tickets across every building." />

      <div className="mb-4 flex flex-wrap gap-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
        >
          <option value="">All statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under review</option>
          <option value="MORE_INFO_REQUIRED">More info required</option>
          <option value="QUOTATION_REQUIRED">Quotation required</option>
          <option value="QUOTATION_REQUESTED">Quotation requested</option>
          <option value="QUOTATION_RECEIVED">Quotation received</option>
          <option value="AWAITING_APPROVAL">Awaiting approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="ESCALATED">Escalated</option>
          <option value="CLOSED">Closed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by title or request #"
          className="min-w-[200px] flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
        />
        <Button onClick={load}>Filter</Button>
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {loading && <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>}

      {!loading && data && data.items.length === 0 && (
        <EmptyState title="No requests match these filters" description="Try a different status or search term." />
      )}

      {!loading && data && data.items.length > 0 && (
        <Table>
          <Thead>
            <Tr>
              <Th>Request #</Th>
              <Th>Title</Th>
              <Th>Unit</Th>
              <Th>Category</Th>
              <Th>Priority</Th>
              <Th>Status</Th>
              <Th>Source</Th>
            </Tr>
          </Thead>
          <Tbody>
            {data.items.map((r) => (
              <Tr key={r.id} clickable onClick={() => router.push(`/requests/${r.id}`)}>
                <Td className="whitespace-nowrap font-mono text-xs">{r.requestNumber}</Td>
                <Td>{r.title}</Td>
                <Td className="whitespace-nowrap">
                  {r.building?.name} {r.unit ? `· ${r.unit.unitNumber}` : ''}
                </Td>
                <Td className="whitespace-nowrap">{r.serviceCategory?.nameEn}</Td>
                <Td className="whitespace-nowrap">
                  <StatusBadge label={r.priority} tone={priorityTone(r.priority)} />
                </Td>
                <Td className="whitespace-nowrap">
                  <StatusBadge label={r.status.replaceAll('_', ' ')} tone={statusTone(r.status)} />
                </Td>
                <Td className="whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">{r.source}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      )}
    </ConsoleShell>
  );
}
