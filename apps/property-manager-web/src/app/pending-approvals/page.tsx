'use client';

import { useEffect, useState } from 'react';
import { Button, Card, EmptyState, PageHeader, StatusBadge } from '@belden/ui-web';
import { ApiError } from '@belden/api-client';
import { ConsoleShell } from '@/components/ConsoleShell';
import { apiClient } from '@/lib/api';

interface PendingApproval {
  id: string;
  level: number;
  quotation: {
    id: string;
    quotationNumber: string;
    version: number;
    totalAmount: number;
    scopeOfWork: string | null;
    validityDate: string | null;
    serviceProvider: { legalName: string };
  };
  request: { id: string; requestNumber: string; title: string; priority: string } | null;
}

function formatAmount(halalas: number): string {
  return `${(halalas / 100).toFixed(2)} SAR`;
}

function priorityTone(priority: string): 'neutral' | 'warning' | 'danger' {
  if (priority === 'URGENT' || priority === 'HIGH') return 'danger';
  if (priority === 'MEDIUM') return 'warning';
  return 'neutral';
}

export default function PendingApprovalsPage() {
  const [rows, setRows] = useState<PendingApproval[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = (): void => {
    apiClient
      .get<PendingApproval[]>('/quotations/pending-approvals')
      .then(setRows)
      .catch((err) => setError(err instanceof ApiError ? err.envelope.message : 'Could not load pending approvals'));
  };

  useEffect(() => {
    load();
  }, []);

  const approve = async (quotationId: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/quotations/${quotationId}/approve`, {});
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : 'Could not approve this quotation');
    } finally {
      setBusy(false);
    }
  };

  const reject = async (quotationId: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/quotations/${quotationId}/reject`, { reason: rejectReason });
      setRejectTarget(null);
      setRejectReason('');
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : 'Could not reject this quotation');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConsoleShell>
      <PageHeader
        title="Pending Approvals"
        description="Quotations routed to you for a decision, under your organization's approval policy."
      />
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {!rows && <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>}
      {rows && rows.length === 0 && (
        <EmptyState
          title="Nothing waiting on you"
          description="Quotations above your team's auto-approval limit will show up here once submitted."
        />
      )}

      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((row) => (
            <Card key={row.id} className="p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-50">
                    {row.request?.title ?? 'Request unavailable'}
                  </p>
                  {row.request && (
                    <p className="font-mono text-xs text-gray-500 dark:text-gray-400">{row.request.requestNumber}</p>
                  )}
                </div>
                {row.request && <StatusBadge label={row.request.priority} tone={priorityTone(row.request.priority)} />}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-gray-500 dark:text-gray-400">{row.quotation.serviceProvider.legalName}</span>
                <StatusBadge label={`v${row.quotation.version}`} tone="neutral" />
                <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
                  {row.quotation.quotationNumber}
                </span>
                <span className="font-medium">{formatAmount(row.quotation.totalAmount)}</span>
              </div>

              {row.quotation.scopeOfWork && (
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{row.quotation.scopeOfWork}</p>
              )}

              {row.quotation.validityDate && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Valid until {new Date(row.quotation.validityDate).toLocaleDateString()}
                </p>
              )}

              {rejectTarget !== row.quotation.id && (
                <div className="mt-3 flex gap-2">
                  <Button onClick={() => approve(row.quotation.id)} disabled={busy}>
                    Approve
                  </Button>
                  <Button variant="danger" onClick={() => setRejectTarget(row.quotation.id)} disabled={busy}>
                    Reject
                  </Button>
                </div>
              )}

              {rejectTarget === row.quotation.id && (
                <div className="mt-3 space-y-2 rounded-md border border-gray-200 p-3 dark:border-gray-800">
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Reason for rejecting (shared with the provider)"
                    rows={2}
                    className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-900"
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="danger"
                      onClick={() => reject(row.quotation.id)}
                      disabled={busy || rejectReason.trim().length < 3}
                    >
                      Confirm reject
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setRejectTarget(null);
                        setRejectReason('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </ul>
      )}
    </ConsoleShell>
  );
}
