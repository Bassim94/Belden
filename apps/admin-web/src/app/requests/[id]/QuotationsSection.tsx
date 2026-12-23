'use client';

import { useEffect, useState } from 'react';
import { Button, Card, StatusBadge } from '@belden/ui-web';
import { ApiError } from '@belden/api-client';
import { apiClient } from '@/lib/api';

interface ServiceProviderRef {
  id: string;
  legalName: string;
}

interface QuotationSummary {
  id: string;
  version: number;
  status: string;
  totalAmount: number;
  scopeOfWork: string | null;
}

interface QuotationRequestRow {
  id: string;
  status: string;
  serviceProvider: ServiceProviderRef;
  quotations: QuotationSummary[];
}

const INVITABLE_STATUSES = ['QUOTATION_REQUIRED', 'QUOTATION_REQUESTED'];

function formatAmount(halalas: number): string {
  return `${(halalas / 100).toFixed(2)} SAR`;
}

export function QuotationsSection({
  requestId,
  requestStatus,
  onRequestChanged,
}: {
  requestId: string;
  requestStatus: string;
  onRequestChanged: () => void;
}) {
  const [rows, setRows] = useState<QuotationRequestRow[] | null>(null);
  const [eligibleProviders, setEligibleProviders] = useState<ServiceProviderRef[] | null>(null);
  const [selectedProviderIds, setSelectedProviderIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reasonTarget, setReasonTarget] = useState<{ quotationId: string; action: 'request-revision' | 'reject' } | null>(
    null,
  );
  const [reasonText, setReasonText] = useState('');

  const load = (): void => {
    apiClient
      .get<QuotationRequestRow[]>(`/requests/${requestId}/quotation-requests`)
      .then(setRows)
      .catch((err) => setError(err instanceof ApiError ? err.envelope.message : 'Could not load quotations'));
  };

  useEffect(() => {
    load();
    if (INVITABLE_STATUSES.includes(requestStatus)) {
      apiClient
        .get<ServiceProviderRef[]>(`/requests/${requestId}/eligible-providers`)
        .then(setEligibleProviders)
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, requestStatus]);

  const invite = async (): Promise<void> => {
    if (selectedProviderIds.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/requests/${requestId}/quotation-requests`, { serviceProviderIds: selectedProviderIds });
      setSelectedProviderIds([]);
      load();
      onRequestChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : 'Could not invite providers');
    } finally {
      setBusy(false);
    }
  };

  const submitForApproval = async (quotationId: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/quotations/${quotationId}/submit-for-approval`);
      load();
      onRequestChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : 'Could not submit for approval');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (quotationId: string, action: 'approve' | 'reject', payload: Record<string, string>) => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/quotations/${quotationId}/${action}`, payload);
      setReasonTarget(null);
      setReasonText('');
      load();
      onRequestChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : `Could not ${action}`);
    } finally {
      setBusy(false);
    }
  };

  const submitReason = async (): Promise<void> => {
    if (!reasonTarget || !reasonText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      if (reasonTarget.action === 'request-revision') {
        await apiClient.post(`/quotations/${reasonTarget.quotationId}/request-revision`, { reason: reasonText });
      } else {
        await apiClient.post(`/quotations/${reasonTarget.quotationId}/reject`, { reason: reasonText });
      }
      setReasonTarget(null);
      setReasonText('');
      load();
      onRequestChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mb-6 p-6">
      <h3 className="mb-3 text-sm font-semibold uppercase text-gray-500 dark:text-gray-400">Quotations</h3>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      {INVITABLE_STATUSES.includes(requestStatus) && (
        <div className="mb-4 rounded-md border border-gray-200 p-3 dark:border-gray-800">
          <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">Invite providers to quote</p>
          {!eligibleProviders && <p className="text-sm text-gray-500 dark:text-gray-400">Loading providers…</p>}
          {eligibleProviders && eligibleProviders.length === 0 && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              No approved providers cover this request&apos;s service category yet.
            </p>
          )}
          {eligibleProviders && eligibleProviders.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              {eligibleProviders.map((p) => (
                <label key={p.id} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedProviderIds.includes(p.id)}
                    onChange={(e) =>
                      setSelectedProviderIds((prev) =>
                        e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                      )
                    }
                  />
                  {p.legalName}
                </label>
              ))}
              <Button onClick={invite} disabled={busy || selectedProviderIds.length === 0}>
                Invite
              </Button>
            </div>
          )}
        </div>
      )}

      {!rows && <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>}
      {rows && rows.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">No providers invited yet.</p>
      )}

      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((row) => {
            const latest = row.quotations[0];
            return (
              <li key={row.id} className="rounded-md border border-gray-200 p-3 dark:border-gray-800">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-gray-900 dark:text-gray-50">{row.serviceProvider.legalName}</span>
                  <StatusBadge label={row.status} tone={row.status === 'ACCEPTED' ? 'success' : row.status === 'DECLINED' ? 'danger' : 'neutral'} />
                </div>

                {!latest && <p className="text-sm text-gray-500 dark:text-gray-400">No quotation submitted yet.</p>}

                {latest && (
                  <div className="text-sm">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="text-gray-500 dark:text-gray-400">v{latest.version}</span>
                      <StatusBadge label={latest.status.replaceAll('_', ' ')} tone="neutral" />
                      <span className="font-medium">{formatAmount(latest.totalAmount)}</span>
                    </div>
                    {latest.scopeOfWork && <p className="mb-2 text-gray-600 dark:text-gray-300">{latest.scopeOfWork}</p>}

                    {reasonTarget?.quotationId === latest.id && (
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <input
                          value={reasonText}
                          onChange={(e) => setReasonText(e.target.value)}
                          placeholder="Reason"
                          className="min-w-[200px] flex-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-sm dark:border-gray-700 dark:bg-gray-900"
                        />
                        <Button onClick={submitReason} disabled={busy || !reasonText.trim()}>
                          Confirm
                        </Button>
                        <Button variant="ghost" onClick={() => setReasonTarget(null)}>
                          Cancel
                        </Button>
                      </div>
                    )}

                    {latest.status === 'SUBMITTED' && reasonTarget?.quotationId !== latest.id && (
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setReasonTarget({ quotationId: latest.id, action: 'request-revision' });
                            setReasonText('');
                          }}
                        >
                          Request revision
                        </Button>
                        <Button onClick={() => submitForApproval(latest.id)} disabled={busy}>
                          Submit for approval
                        </Button>
                      </div>
                    )}

                    {latest.status === 'UNDER_REVIEW' && reasonTarget?.quotationId !== latest.id && (
                      <div className="flex gap-2">
                        <Button variant="danger" onClick={() => setReasonTarget({ quotationId: latest.id, action: 'reject' })}>
                          Reject
                        </Button>
                        <Button onClick={() => decide(latest.id, 'approve', {})} disabled={busy}>
                          Approve
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
