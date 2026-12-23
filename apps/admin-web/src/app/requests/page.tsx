'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { StatusBadge } from '@belden/ui-web';
import { ApiError } from '@belden/api-client';
import { apiClient, getStoredAccessToken } from '@/lib/api';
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
    if (!getStoredAccessToken()) {
      router.push('/login');
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Maintenance Requests</h1>
        <Link href="/dashboard" className="text-sm text-brand-600 hover:underline">
          ← Dashboard
        </Link>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800"
        >
          <option value="">All statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under review</option>
          <option value="MORE_INFO_REQUIRED">More info required</option>
          <option value="QUOTATION_REQUIRED">Quotation required</option>
          <option value="REJECTED">Rejected</option>
          <option value="ESCALATED">Escalated</option>
          <option value="CLOSED">Closed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by title or request #"
          className="flex-1 min-w-[200px] rounded-md border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800"
        />
        <button
          onClick={load}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Filter
        </button>
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {loading && <p className="text-sm text-gray-500">Loading…</p>}

      {!loading && data && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
          <table className="min-w-full divide-y divide-gray-200 text-sm dark:divide-gray-800">
            <thead className="bg-gray-50 text-left text-xs font-medium uppercase text-gray-500 dark:bg-gray-900 dark:text-gray-400">
              <tr>
                <th className="px-4 py-3">Request #</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white dark:divide-gray-800 dark:bg-gray-950">
              {data.items.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => router.push(`/requests/${r.id}`)}
                  className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900"
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{r.requestNumber}</td>
                  <td className="px-4 py-3">{r.title}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {r.building?.name} {r.unit ? `· ${r.unit.unitNumber}` : ''}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">{r.serviceCategory?.nameEn}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <StatusBadge label={r.priority} tone={priorityTone(r.priority)} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <StatusBadge label={r.status.replaceAll('_', ' ')} tone={statusTone(r.status)} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{r.source}</td>
                </tr>
              ))}
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    No requests match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
