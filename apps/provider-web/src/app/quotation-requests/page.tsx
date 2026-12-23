'use client';

import { useEffect, useState } from 'react';
import { Button, Card, EmptyState, PageHeader, StatusBadge } from '@belden/ui-web';
import { ApiError } from '@belden/api-client';
import { ConsoleShell } from '@/components/ConsoleShell';
import { apiClient } from '@/lib/api';

interface QuotationSummary {
  id: string;
  version: number;
  status: string;
  totalAmount: number;
}

interface QuotationRequestRow {
  id: string;
  status: string;
  request: { id: string; requestNumber: string; title: string; status: string; priority: string };
  quotations: QuotationSummary[];
}

interface QuoteForm {
  labourCost: string;
  materialCost: string;
  scopeOfWork: string;
  warrantyPeriodDays: string;
}

const EMPTY_FORM: QuoteForm = { labourCost: '', materialCost: '', scopeOfWork: '', warrantyPeriodDays: '' };

function formatAmount(halalas: number): string {
  return `${(halalas / 100).toFixed(2)} SAR`;
}

function inviteTone(status: string): 'neutral' | 'success' | 'danger' {
  if (status === 'ACCEPTED') return 'success';
  if (status === 'DECLINED' || status === 'EXPIRED') return 'danger';
  return 'neutral';
}

export default function QuotationRequestsPage() {
  const [rows, setRows] = useState<QuotationRequestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formTarget, setFormTarget] = useState<string | null>(null);
  const [form, setForm] = useState<QuoteForm>(EMPTY_FORM);

  const load = (): void => {
    apiClient
      .get<QuotationRequestRow[]>('/quotation-requests')
      .then(setRows)
      .catch((err) => setError(err instanceof ApiError ? err.envelope.message : 'Could not load invitations'));
  };

  useEffect(() => {
    load();
  }, []);

  const respond = async (id: string, accept: boolean): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/quotation-requests/${id}/respond`, { accept });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : 'Could not respond');
    } finally {
      setBusy(false);
    }
  };

  const submitQuote = async (id: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/quotation-requests/${id}/quotations`, {
        labourCost: Math.round(Number(form.labourCost) * 100),
        materialCost: Math.round(Number(form.materialCost) * 100),
        scopeOfWork: form.scopeOfWork || undefined,
        warrantyPeriodDays: form.warrantyPeriodDays ? Number(form.warrantyPeriodDays) : undefined,
      });
      setFormTarget(null);
      setForm(EMPTY_FORM);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.envelope.message : 'Could not submit quotation');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConsoleShell>
      <PageHeader title="Quotation Requests" description="Invitations to quote on maintenance requests." />
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {!rows && <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>}
      {rows && rows.length === 0 && (
        <EmptyState title="No invitations yet" description="You'll see requests here once Belden Ops invites you to quote." />
      )}

      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((row) => {
            const latest = row.quotations[0];
            const canSubmit = row.status === 'ACCEPTED' && (!latest || latest.status === 'REVISION_REQUESTED');
            return (
              <Card key={row.id} className="p-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-gray-50">{row.request.title}</p>
                    <p className="font-mono text-xs text-gray-500 dark:text-gray-400">{row.request.requestNumber}</p>
                  </div>
                  <div className="flex gap-2">
                    <StatusBadge label={row.request.priority} tone="neutral" />
                    <StatusBadge label={row.status} tone={inviteTone(row.status)} />
                  </div>
                </div>

                {row.status === 'SENT' && (
                  <div className="flex gap-2">
                    <Button onClick={() => respond(row.id, true)} disabled={busy}>
                      Accept
                    </Button>
                    <Button variant="secondary" onClick={() => respond(row.id, false)} disabled={busy}>
                      Decline
                    </Button>
                  </div>
                )}

                {latest && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-gray-500 dark:text-gray-400">Your quote v{latest.version}</span>
                    <StatusBadge label={latest.status.replaceAll('_', ' ')} tone="neutral" />
                    <span className="font-medium">{formatAmount(latest.totalAmount)}</span>
                  </div>
                )}

                {canSubmit && formTarget !== row.id && (
                  <div className="mt-3">
                    <Button onClick={() => setFormTarget(row.id)}>
                      {latest ? 'Submit revised quote' : 'Submit quote'}
                    </Button>
                  </div>
                )}

                {canSubmit && formTarget === row.id && (
                  <div className="mt-3 space-y-2 rounded-md border border-gray-200 p-3 dark:border-gray-800">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={form.labourCost}
                        onChange={(e) => setForm({ ...form, labourCost: e.target.value })}
                        placeholder="Labour cost (SAR)"
                        type="number"
                        min="0"
                        className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                      <input
                        value={form.materialCost}
                        onChange={(e) => setForm({ ...form, materialCost: e.target.value })}
                        placeholder="Material cost (SAR)"
                        type="number"
                        min="0"
                        className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                    </div>
                    <input
                      value={form.scopeOfWork}
                      onChange={(e) => setForm({ ...form, scopeOfWork: e.target.value })}
                      placeholder="Scope of work"
                      className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-900"
                    />
                    <input
                      value={form.warrantyPeriodDays}
                      onChange={(e) => setForm({ ...form, warrantyPeriodDays: e.target.value })}
                      placeholder="Warranty (days, optional)"
                      type="number"
                      min="0"
                      className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-900"
                    />
                    <div className="flex gap-2">
                      <Button
                        onClick={() => submitQuote(row.id)}
                        disabled={busy || !form.labourCost || !form.materialCost}
                      >
                        Submit
                      </Button>
                      <Button variant="ghost" onClick={() => setFormTarget(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </ul>
      )}
    </ConsoleShell>
  );
}
