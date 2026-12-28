'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import type {
  CampaignRecipientsPage,
  CampaignSummary,
  DeliveryStatus,
  MailPurpose,
} from '@/modules/mail/preview.types';

function purposeLabel(purpose: MailPurpose) {
  if (purpose === 'REMINDER') return 'Reminder';
  if (purpose === 'UPDATE') return 'Schedule update';
  if (purpose === 'THANKS') return 'Thank-you & gallery';
  return 'Invitation';
}

const statusOptions: readonly ('' | DeliveryStatus)[] = [
  '',
  'Sent',
  'Pending',
  'Sending',
  'Failed',
  'Skipped',
  'Needs review',
];

function randomObjectIdHex() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function statusPillClass(status: DeliveryStatus) {
  if (status === 'Sent') return 'bg-secondary-container/70 text-primary';
  if (status === 'Failed') return 'bg-error-container/70 text-on-error-container';
  if (status === 'Needs review') return 'bg-tertiary-fixed/70 text-on-tertiary-fixed';
  return 'bg-surface-container-high text-on-surface-variant';
}

function campaignLabel(campaign: CampaignSummary) {
  if (campaign.needsReview)
    return { text: 'Needs review', className: 'bg-tertiary-fixed/70 text-on-tertiary-fixed' };
  if (campaign.processing > 0)
    return { text: 'Sending', className: 'bg-secondary-container/70 text-primary' };
  if (campaign.pending > 0)
    return { text: 'Resumable', className: 'bg-primary-fixed/60 text-primary' };
  if (campaign.failed > 0 && campaign.sent === 0)
    return { text: 'Failed', className: 'bg-error-container/70 text-on-error-container' };
  return { text: 'Complete', className: 'bg-secondary-container/70 text-primary' };
}

function RecipientsDialog({
  campaign,
  onClose,
}: {
  campaign: CampaignSummary | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<'' | DeliveryStatus>('');
  const [page, setPage] = useState<CampaignRecipientsPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (
      target: CampaignSummary,
      nextFilter: '' | DeliveryStatus,
      offset = 0,
      append = false,
    ) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ limit: '25', offset: String(offset) });
        if (nextFilter) params.set('status', nextFilter);
        const res = await fetch(`/api/v1/mail/${target.campaignId}/recipients?${params}`, {
          cache: 'no-store',
        });
        const json = (await res.json().catch(() => ({}))) as {
          data?: CampaignRecipientsPage;
          error?: { message?: string };
        };
        if (!res.ok || !json.data) {
          setError(json.error?.message ?? 'Could not load recipients.');
          return;
        }
        setPage((current) =>
          append && current
            ? { ...json.data!, items: [...current.items, ...json.data!.items] }
            : json.data!,
        );
      } catch {
        setError('Connection failed while loading recipients.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (campaign) {
      setFilter('');
      setPage(null);
      if (!dialog.open) dialog.showModal();
      void load(campaign, '');
    } else if (dialog.open) {
      dialog.close();
    }
  }, [campaign, load]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="campaign-recipients-title"
      onCancel={onClose}
      onClose={() => {
        if (campaign) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[88dvh] w-[min(42rem,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-outline-variant bg-white p-0 text-on-surface shadow-dashboard open:flex backdrop:bg-primary/40"
    >
      <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
        <div>
          <h2 id="campaign-recipients-title" className="font-display text-headline-md text-primary">
            Campaign recipients
          </h2>
          {campaign && (
            <p className="mt-0.5 text-body-sm text-on-surface-variant">
              {campaign.sent} sent · {campaign.pending} pending · {campaign.failed} failed ·{' '}
              {campaign.skipped} skipped
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-3 text-label-md text-primary hover:bg-surface-container-low"
        >
          Close
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-outline-variant/60 bg-surface px-5 py-3">
        {statusOptions.map((opt) => (
          <button
            key={opt || 'all'}
            type="button"
            aria-pressed={filter === opt}
            onClick={() => {
              setFilter(opt);
              if (campaign) void load(campaign, opt);
            }}
            className={`min-h-9 cursor-pointer rounded-full px-3 text-label-sm ${
              filter === opt
                ? 'bg-primary-container text-white'
                : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            {opt || 'All'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {error && (
          <p role="alert" className="mb-3 text-body-sm text-error">
            {error}
          </p>
        )}
        {!page && loading && <p className="text-body-sm text-on-surface-variant">Loading…</p>}
        {page && page.items.length === 0 && (
          <p className="text-body-sm text-on-surface-variant">
            No recipients match this status filter.
          </p>
        )}
        {page && page.items.length > 0 && (
          <ul className="divide-y divide-outline-variant/60">
            {page.items.map((row) => (
              <li
                key={`${row.sequence}-${row.householdId}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-primary">{row.name}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    Batch {row.sequence}
                    {row.email ? ` · ${row.email}` : ''}
                    {row.errorReason ? ` · ${row.errorReason}` : ''}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-label-sm ${statusPillClass(row.status)}`}
                >
                  {row.status}
                </span>
              </li>
            ))}
          </ul>
        )}
        {campaign && page && page.nextOffset !== null && (
          <div className="mt-4 text-center">
            <button
              type="button"
              disabled={loading}
              onClick={() => void load(campaign, filter, page.nextOffset!, true)}
              className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-md text-primary hover:bg-surface-container-low disabled:opacity-50"
            >
              {loading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

export function CampaignPanel({
  campaigns,
  onCampaignsChange,
  onProgress,
}: {
  campaigns: CampaignSummary[];
  onCampaignsChange: (next: CampaignSummary[]) => void;
  onProgress?: () => void;
}) {
  const [runningId, setRunningId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState<CampaignSummary | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const pauseRef = useRef(false);

  const upsertCampaign = useCallback(
    (updated: CampaignSummary) => {
      const exists = campaigns.some((c) => c.campaignId === updated.campaignId);
      const next = exists
        ? campaigns.map((c) => (c.campaignId === updated.campaignId ? updated : c))
        : [updated, ...campaigns];
      onCampaignsChange(next);
    },
    [campaigns, onCampaignsChange],
  );

  // Poll active PROCESSING campaigns every 5s while tab is visible.
  const hasProcessing = campaigns.some((c) => c.processing > 0);
  useEffect(() => {
    if (!hasProcessing) return;
    const id = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/v1/mail', { cache: 'no-store' });
        if (!res.ok) return;
        const json = (await res.json()) as { data?: { items?: CampaignSummary[] } };
        if (json.data?.items) onCampaignsChange(json.data.items);
      } catch {
        // Keep current snapshot until next poll.
      }
    }, 5_000);
    return () => window.clearInterval(id);
  }, [hasProcessing, onCampaignsChange]);

  async function resumeCampaign(campaign: CampaignSummary) {
    if (runningId || !campaign.nextSequence) return;
    pauseRef.current = false;
    setRunningId(campaign.campaignId);
    setError('');
    setFeedback('');

    let current = campaign;
    try {
      const csrf = await teamCsrfToken();
      while (current.nextSequence !== null && !pauseRef.current) {
        const res = await fetch(`/api/v1/mail/${current.campaignId}/next`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-csrf-token': csrf,
          },
          body: JSON.stringify({ sequence: current.nextSequence }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          data?: CampaignSummary;
          error?: { message?: string };
        };
        if (!res.ok || !json.data) {
          setError(
            json.error?.message ??
              'Could not send the next batch. Refresh to check saved progress.',
          );
          break;
        }
        current = json.data;
        upsertCampaign(current);
        onProgress?.();
      }
      if (pauseRef.current && current.nextSequence !== null) {
        setFeedback(`Paused with ${current.sent} sent and ${current.pending} pending.`);
      } else if (current.nextSequence === null) {
        setFeedback(
          `Campaign finished: ${current.sent} sent, ${current.failed} failed, ${current.skipped} skipped.`,
        );
      }
    } catch {
      setError('Connection interrupted. Saved progress is safe — click Resume to continue.');
    } finally {
      setRunningId(null);
      pauseRef.current = false;
    }
  }

  async function handleRetry(campaign: CampaignSummary) {
    if (retryingId || runningId) return;
    setRetryingId(campaign.campaignId);
    setError('');
    setFeedback('');
    try {
      const csrf = await teamCsrfToken();
      const res = await fetch(`/api/v1/mail/${campaign.campaignId}/retry`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ campaignId: randomObjectIdHex() }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: CampaignSummary;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message ?? 'Could not queue retry campaign.');
        return;
      }
      onCampaignsChange([json.data, ...campaigns]);
      setFeedback(
        `Queued retry campaign for ${json.data.total} failed ${json.data.total === 1 ? 'family' : 'families'}.`,
      );
    } catch {
      setError('Connection failed while queueing retry.');
    } finally {
      setRetryingId(null);
    }
  }

  if (!campaigns.length) return null;

  return (
    <section
      aria-labelledby="campaigns-heading"
      className="space-y-4 rounded-2xl border border-outline-variant bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="campaigns-heading" className="text-title-md text-primary">
            Email campaigns
          </h2>
          <p className="text-body-sm text-on-surface-variant">
            Sent in resumable batches of up to 50 individual emails.
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-error-container/60 px-3.5 py-2.5 text-body-sm text-on-error-container"
        >
          {error}
        </p>
      )}
      {feedback && (
        <p
          role="status"
          className="rounded-xl bg-secondary-container/60 px-3.5 py-2.5 text-body-sm text-primary"
        >
          {feedback}
        </p>
      )}

      <ul className="space-y-3">
        {campaigns.map((campaign) => {
          const badge = campaignLabel(campaign);
          const total = campaign.total || 1;
          const sentPct = (campaign.sent / total) * 100;
          const reviewPct = (campaign.needsReviewCount / total) * 100;
          const failedPct = (campaign.failed / total) * 100;
          const skippedPct = (campaign.skipped / total) * 100;
          const pct = Math.round(sentPct + reviewPct + failedPct + skippedPct);
          const isRunning = runningId === campaign.campaignId;
          return (
            <li
              key={campaign.campaignId}
              className="rounded-xl border border-outline-variant bg-surface/50 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-label-sm ${badge.className}`}>
                      {badge.text}
                    </span>
                    <span className="rounded-full bg-primary-fixed/40 px-2.5 py-0.5 text-label-sm text-primary">
                      {purposeLabel(campaign.purpose)}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-label-sm text-on-surface-variant border border-outline-variant/60">
                      {campaign.provider === 'gmail' ? 'Gmail' : 'Resend'}
                    </span>
                    {campaign.retryOfCampaignId && (
                      <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 text-label-sm text-on-surface-variant">
                        Retry
                      </span>
                    )}
                    <span className="text-body-sm text-on-surface-variant tabular-nums">
                      Batch {campaign.completedBatches} of {campaign.batchCount}
                    </span>
                  </div>
                  <p className="text-body-sm text-on-surface-variant tabular-nums">
                    {campaign.sent} sent · {campaign.pending} pending · {campaign.failed} failed ·{' '}
                    {campaign.skipped} skipped
                    {campaign.needsReviewCount > 0
                      ? ` · ${campaign.needsReviewCount} needs review`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {campaign.nextSequence !== null &&
                    (isRunning ? (
                      <button
                        type="button"
                        onClick={() => {
                          pauseRef.current = true;
                        }}
                        className="min-h-9 cursor-pointer rounded-xl border border-outline-variant bg-white px-3.5 py-1.5 text-label-md text-primary hover:bg-surface-container-low"
                      >
                        Pause
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(runningId)}
                        onClick={() => void resumeCampaign(campaign)}
                        className="min-h-9 cursor-pointer rounded-xl bg-primary-container px-3.5 py-1.5 text-label-md text-white hover:bg-primary disabled:opacity-50"
                      >
                        Resume sending
                      </button>
                    ))}
                  {campaign.failed > 0 && campaign.nextSequence === null && (
                    <button
                      type="button"
                      disabled={Boolean(retryingId || runningId)}
                      onClick={() => void handleRetry(campaign)}
                      className="min-h-9 cursor-pointer rounded-xl border border-outline-variant bg-white px-3.5 py-1.5 text-label-md text-primary hover:bg-surface-container-low disabled:opacity-50"
                    >
                      {retryingId === campaign.campaignId
                        ? 'Queueing…'
                        : `Retry failed (${campaign.failed})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInspecting(campaign)}
                    className="min-h-9 cursor-pointer rounded-xl border border-outline-variant bg-white px-3.5 py-1.5 text-label-md text-primary hover:bg-surface-container-low"
                  >
                    View recipients
                  </button>
                </div>
              </div>

              <div
                aria-label={`${pct}% processed (${campaign.sent} sent, ${campaign.failed} failed)`}
                className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
              >
                {sentPct > 0 && (
                  <div
                    className="h-full bg-primary-container transition-all"
                    style={{ width: `${sentPct}%` }}
                  />
                )}
                {reviewPct > 0 && (
                  <div
                    className="h-full bg-tertiary-fixed-dim transition-all"
                    style={{ width: `${reviewPct}%` }}
                  />
                )}
                {failedPct > 0 && (
                  <div
                    className="h-full bg-error transition-all"
                    style={{ width: `${failedPct}%` }}
                  />
                )}
                {skippedPct > 0 && (
                  <div
                    className="h-full bg-outline-variant transition-all"
                    style={{ width: `${skippedPct}%` }}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <RecipientsDialog campaign={inspecting} onClose={() => setInspecting(null)} />
    </section>
  );
}
