'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { StatusBadge } from '@belden/ui-web';
import { ApiError } from '@belden/api-client';
import { apiClient, getStoredAccessToken } from '@/lib/api';
import { priorityTone, statusTone } from '@/lib/request-tone';

interface StatusHistoryEntry {
  id: string;
  previousStatus: string | null;
  newStatus: string;
  changedByRole: string;
  notes: string | null;
  occurredAt: string;
}

interface RequestDetail {
  id: string;
  requestNumber: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  source: string;
  contactPhone: string | null;
  internalNotes: string | null;
  customerVisibleNotes: string | null;
  createdAt: string;
  building: { name: string } | null;
  unit: { unitNumber: string } | null;
  serviceCategory: { nameEn: string } | null;
  statusHistory: StatusHistoryEntry[];
}

interface Attachment {
  id: string;
  fileName: string;
  mimeType: string;
  kind: string;
  sizeBytes: string;
  createdAt: string;
}

// Transitions this console exposes manually — a subset of the full 24-status matrix, matching
// packages/shared-types/src/request-actions.ts's RULES table (downstream transitions are driven
// by the Quotations/Scheduling/Work Orders modules once those phases land, not from here).
const MANUAL_TRANSITIONS = [
  { value: 'UNDER_REVIEW', label: 'Move to Under Review' },
  { value: 'MORE_INFO_REQUIRED', label: 'Request more info from resident' },
  { value: 'QUOTATION_REQUIRED', label: 'Mark Quotation Required' },
  { value: 'REJECTED', label: 'Reject' },
  { value: 'ESCALATED', label: 'Escalate' },
  { value: 'CANCELLED', label: 'Cancel' },
];

const REASON_FIELD: Record<string, string> = {
  REJECTED: 'rejectionReason',
  ESCALATED: 'escalationReason',
  CANCELLED: 'cancellationReason',
};

function apiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api/v1';
}

export default function RequestDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toStatus, setToStatus] = useState(MANUAL_TRANSITIONS[0].value);
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback((): void => {
    apiClient
      .get<RequestDetail>(`/requests/${params.id}`)
      .then(setRequest)
      .catch((err) => setError(err instanceof ApiError ? err.envelope.message : 'Could not load request'));
    apiClient
      .get<Attachment[]>(`/requests/${params.id}/attachments`)
      .then(setAttachments)
      .catch(() => undefined);
  }, [params.id]);

  useEffect(() => {
    if (!getStoredAccessToken()) {
      router.push('/login');
      return;
    }
    load();
  }, [router, load]);

  const submitTransition = async (): Promise<void> => {
    setSubmitting(true);
    setActionError(null);
    try {
      const reasonField = REASON_FIELD[toStatus];
      await apiClient.patch(`/requests/${params.id}/status`, {
        toStatus,
        notes: notes || undefined,
        ...(reasonField ? { [reasonField]: reason } : {}),
      });
      setNotes('');
      setReason('');
      load();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.envelope.message : 'Transition failed');
    } finally {
      setSubmitting(false);
    }
  };

  const uploadFile = async (file: File): Promise<void> => {
    setUploading(true);
    setActionError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${apiBaseUrl()}/requests/${params.id}/attachments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getStoredAccessToken() ?? ''}` },
        body: form,
      });
      if (!res.ok) {
        const envelope = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(envelope.message ?? 'Upload failed');
      }
      load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const downloadAttachment = async (attachment: Attachment): Promise<void> => {
    const res = await fetch(`${apiBaseUrl()}/requests/${params.id}/attachments/${attachment.id}`, {
      headers: { Authorization: `Bearer ${getStoredAccessToken() ?? ''}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-red-600">{error}</p>
      </main>
    );
  }

  if (!request) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-gray-500">Loading…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href="/requests" className="mb-4 inline-block text-sm text-brand-600 hover:underline">
        ← All requests
      </Link>

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="font-mono text-sm text-gray-500">{request.requestNumber}</h1>
          <div className="flex gap-2">
            <StatusBadge label={request.priority} tone={priorityTone(request.priority)} />
            <StatusBadge label={request.status.replaceAll('_', ' ')} tone={statusTone(request.status)} />
          </div>
        </div>
        <h2 className="mb-2 text-xl font-semibold">{request.title}</h2>
        <p className="mb-4 whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">{request.description}</p>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-gray-500">Unit</dt>
            <dd>
              {request.building?.name} {request.unit ? `· ${request.unit.unitNumber}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-gray-500">Category</dt>
            <dd>{request.serviceCategory?.nameEn}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Source</dt>
            <dd>{request.source}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Contact phone</dt>
            <dd>{request.contactPhone ?? '—'}</dd>
          </div>
        </dl>
        {request.internalNotes && (
          <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <span className="font-medium">Internal note: </span>
            {request.internalNotes}
          </div>
        )}
      </div>

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <h3 className="mb-3 text-sm font-semibold uppercase text-gray-500">Status history</h3>
        <ol className="space-y-2">
          {request.statusHistory.map((h) => (
            <li key={h.id} className="flex items-center gap-2 text-sm">
              <StatusBadge label={h.newStatus.replaceAll('_', ' ')} tone={statusTone(h.newStatus)} />
              <span className="text-gray-500">by {h.changedByRole}</span>
              <span className="text-xs text-gray-400">{new Date(h.occurredAt).toLocaleString()}</span>
              {h.notes && <span className="text-gray-600">— {h.notes}</span>}
            </li>
          ))}
        </ol>
      </div>

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <h3 className="mb-3 text-sm font-semibold uppercase text-gray-500">Change status</h3>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={toStatus}
            onChange={(e) => setToStatus(e.target.value)}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800"
          >
            {MANUAL_TRANSITIONS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="flex-1 min-w-[160px] rounded-md border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800"
          />
          {REASON_FIELD[toStatus] && (
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (required)"
              className="flex-1 min-w-[160px] rounded-md border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800"
            />
          )}
          <button
            onClick={submitTransition}
            disabled={submitting}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            Apply
          </button>
        </div>
        {actionError && <p className="mt-2 text-sm text-red-600">{actionError}</p>}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <h3 className="mb-3 text-sm font-semibold uppercase text-gray-500">Photos &amp; videos</h3>
        <ul className="mb-3 space-y-1">
          {attachments.map((a) => (
            <li key={a.id}>
              <button onClick={() => downloadAttachment(a)} className="text-sm text-brand-600 hover:underline">
                {a.kind === 'IMAGE' ? '📷' : a.kind === 'VIDEO' ? '🎥' : '📄'} {a.fileName}
              </button>
            </li>
          ))}
          {attachments.length === 0 && <li className="text-sm text-gray-500">No attachments yet.</li>}
        </ul>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,application/pdf"
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) uploadFile(file);
          }}
          className="text-sm"
        />
        {uploading && <p className="mt-2 text-sm text-gray-500">Uploading…</p>}
      </div>
    </main>
  );
}
