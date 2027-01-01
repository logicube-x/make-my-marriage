'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ShareLinkActions } from '@/components/share-link-actions';
import { GalleryShell } from '@/modules/gallery/components/gallery-shell';
import {
  loadThanksRecipientsAction,
  previewThanksAction,
  publishThankYouAction,
  refreshThanksOverviewAction,
  retryFailedThanksAction,
  sendNextThanksBatchAction,
  sendThanksCampaignAction,
} from '@/modules/gallery/thanks.actions';
import type {
  ThanksOverviewData,
  ThanksPreviewData,
  ThanksRecipientRow,
} from '@/modules/gallery/thanks.types';
import type { CampaignSummary } from '@/modules/mail/preview.types';

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' }).format(new Date(iso));
}

function defaultExpiryDate(galleryEndAt: string | null) {
  const thirtyDays = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const max = galleryEndAt ? galleryEndAt.slice(0, 10) : '';
  return max && thirtyDays > max ? max : thirtyDays;
}

function statusPillClass(status: string) {
  if (status === 'Sent') return 'bg-secondary-container text-primary';
  if (status === 'Failed' || status === 'Needs review')
    return 'bg-error-container text-on-error-container';
  if (status === 'Sending' || status === 'Pending')
    return 'bg-tertiary-fixed/70 text-on-tertiary-fixed';
  return 'bg-surface-container-high text-on-surface-variant';
}

export function ThankYouView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  showDayMode,
  initialData,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  showDayMode: boolean;
  initialData: ThanksOverviewData;
}) {
  const [data, setData] = useState<ThanksOverviewData>(initialData);
  const [thankYouDraft, setThankYouDraft] = useState(initialData.thankYouMessage);
  const [subject, setSubject] = useState(`Thank you & wedding photos — ${initialData.weddingName}`);
  const [expiresOn, setExpiresOn] = useState(defaultExpiryDate(initialData.galleryEndAt));
  const [allowUpload, setAllowUpload] = useState(true);
  const [selectionMode, setSelectionMode] = useState<'ALL' | 'CUSTOM'>('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialData.households.filter((h) => h.eligible).map((h) => h.id)),
  );
  const [savingNote, setSavingNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noteStatus, setNoteStatus] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [preview, setPreview] = useState<ThanksPreviewData | null>(null);
  const [activeGalleryUrl, setActiveGalleryUrl] = useState('');
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<ThanksRecipientRow[] | null>(null);
  const [recipientsForId, setRecipientsForId] = useState<string | null>(null);
  const previewDialogRef = useRef<HTMLDialogElement>(null);

  const maxDate = data.galleryEndAt ? data.galleryEndAt.slice(0, 10) : '';

  useEffect(() => {
    const dialog = previewDialogRef.current;
    if (!dialog) return;
    if (preview) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [preview]);

  const targetHouseholdIds = useMemo(() => {
    if (selectionMode === 'ALL') return data.households.map((h) => h.id);
    return [...selectedIds];
  }, [selectionMode, selectedIds, data.households]);

  async function refreshOverview() {
    const res = await refreshThanksOverviewAction();
    if (res.ok) setData(res.data);
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (savingNote) return;
    setSavingNote(true);
    setNoteStatus('');
    setError('');
    try {
      const res = await publishThankYouAction(thankYouDraft);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setData((old) => ({
        ...old,
        thankYouMessage: res.data.message,
        hasPublishedMessage: true,
        publishedAt: res.data.publishedAt,
      }));
      setNoteStatus('Thank-you note published. Guests will see it at the top of the gallery.');
    } catch {
      setError('Could not save your thank-you message.');
    } finally {
      setSavingNote(false);
    }
  }

  async function handlePreview() {
    if (busy || !targetHouseholdIds.length) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const expiresAt = expiresOn
        ? new Date(`${expiresOn}T23:59:59.000Z`).toISOString()
        : undefined;
      const res = await previewThanksAction({
        householdIds: targetHouseholdIds,
        subject,
        message: thankYouDraft,
        ...(expiresAt && { expiresAt }),
        allowUpload,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setPreview(res.data);
    } catch {
      setError('Could not generate recipient preview.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSend() {
    if (!preview || busy) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const res = await sendThanksCampaignAction({
        campaignId: preview.campaignId,
        selectionDigest: preview.selectionDigest,
        householdIds: preview.recipients.map((r) => r.id),
        subject: preview.subject,
        message: preview.message,
        expiresAt: preview.expiresAt,
        allowUpload: preview.allowUpload,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (res.data.galleryUrl) setActiveGalleryUrl(res.data.galleryUrl);
      setActiveCampaignId(res.data.campaign.campaignId);
      setPreview(null);
      setFeedback(
        `Batch complete: ${res.data.batchSent} sent, ${res.data.batchFailed} failed, ${res.data.batchSkipped} skipped${res.data.batchNeedsReview ? `, ${res.data.batchNeedsReview} need review` : ''}.`,
      );
      await refreshOverview();
    } catch {
      setError('Could not dispatch thank-you emails.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendNext(campaign: CampaignSummary) {
    if (busy || !activeGalleryUrl || activeCampaignId !== campaign.campaignId) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const res = await sendNextThanksBatchAction({
        campaignId: campaign.campaignId,
        subject,
        message: thankYouDraft,
        galleryUrl: activeGalleryUrl,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setFeedback(
        `Next batch processed: ${res.data.batchSent} sent, ${res.data.batchFailed} failed, ${res.data.batchSkipped} skipped.`,
      );
      await refreshOverview();
    } catch {
      setError('Could not send the next batch.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRetryFailed(campaign: CampaignSummary) {
    if (busy) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const expiresAt = expiresOn
        ? new Date(`${expiresOn}T23:59:59.000Z`).toISOString()
        : new Date(Date.now() + 30 * 86_400_000).toISOString();
      const res = await retryFailedThanksAction({
        sourceCampaignId: campaign.campaignId,
        subject,
        message: thankYouDraft,
        expiresAt,
        allowUpload,
        ...(activeCampaignId === campaign.campaignId &&
          activeGalleryUrl && { galleryUrl: activeGalleryUrl }),
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (res.data.galleryUrl) setActiveGalleryUrl(res.data.galleryUrl);
      setActiveCampaignId(res.data.campaign.campaignId);
      setFeedback(
        `Retry batch finished: ${res.data.batchSent} sent, ${res.data.batchFailed} failed.`,
      );
      await refreshOverview();
    } catch {
      setError('Could not retry failed recipients.');
    } finally {
      setBusy(false);
    }
  }

  async function openRecipients(campaignId: string) {
    if (recipientsForId === campaignId) {
      setRecipientsForId(null);
      setRecipients(null);
      return;
    }
    setError('');
    const res = await loadThanksRecipientsAction(campaignId);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setRecipientsForId(campaignId);
    setRecipients(res.data.items);
  }

  return (
    <GalleryShell
      title="Thank-You & Gallery Emails"
      fullName={fullName}
      weddingName={weddingName}
      weddingDateLabel={weddingDateLabel}
      initials={initials}
      weddingAvatarUrl={weddingAvatarUrl}
      userAvatarUrl={userAvatarUrl}
      showDayMode={showDayMode}
    >
      <div className="space-y-2">
        <Link href="/gallery" className="text-label-md text-primary-container hover:underline">
          ← Photo Gallery
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-headline-lg text-primary">
              Thank-you &amp; gallery distribution
            </h1>
            <p className="mt-1 text-body-md text-on-surface-variant">
              Publish a note from the couple and send private gallery links when you are ready.
            </p>
          </div>
          <span className="rounded-full bg-secondary-container/70 px-3 py-1 text-label-sm text-primary tabular-nums">
            {data.approvedPhotoCount} approved {data.approvedPhotoCount === 1 ? 'photo' : 'photos'}{' '}
            · {data.albumCount} {data.albumCount === 1 ? 'album' : 'albums'}
          </span>
        </div>
      </div>

      {data.isExpired ? (
        <div
          role="alert"
          className="rounded-xl border border-error/30 bg-error-container/60 px-4 py-3 text-body-sm text-on-error-container"
        >
          This gallery expired on{' '}
          {data.galleryEndAt ? formatDate(data.galleryEndAt) : 'its end date'}. New thank-you
          gallery campaigns are closed.
        </div>
      ) : data.galleryEndAt ? (
        <div
          className={`rounded-xl border px-4 py-3 text-body-sm ${
            data.expiringSoon
              ? 'border-tertiary-fixed-dim bg-tertiary-fixed/50 text-on-tertiary-fixed'
              : 'border-outline-variant bg-white text-on-surface-variant'
          }`}
        >
          Gallery expiry date included in emails:{' '}
          <strong className="text-primary">{formatDate(data.galleryEndAt)}</strong>
        </div>
      ) : (
        <div className="rounded-xl border border-outline-variant bg-white px-4 py-3 text-body-sm text-on-surface-variant">
          Your wedding date is not set yet, so emails will not show a 6-month expiry deadline.
        </div>
      )}

      {!data.senderConfigured && (
        <div
          role="note"
          className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 px-4 py-3 text-body-sm text-on-tertiary-fixed"
        >
          Email sender is not configured on this environment. You can publish the thank-you note and
          preview recipients now; sending activates once Resend or Gmail is configured.
        </div>
      )}

      {feedback && (
        <p
          role="status"
          className="rounded-xl bg-secondary-container/60 px-4 py-3 text-body-sm text-primary"
        >
          {feedback}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
        >
          {error}
        </p>
      )}

      {/* 1. Thank-you message editor + live guest card preview */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleSaveNote}
          className="flex flex-col gap-4 rounded-2xl border border-outline-variant bg-white p-5 shadow-ambient"
        >
          <div>
            <p className="text-label-sm tracking-wider text-secondary uppercase">Step 1</p>
            <h2 className="font-display text-headline-md text-primary">Couple’s thank-you note</h2>
          </div>

          <label className="block text-label-md text-on-surface-variant">
            Message shown at the top of the guest gallery and inside thank-you emails
            <textarea
              required
              rows={5}
              minLength={10}
              maxLength={1200}
              value={thankYouDraft}
              onChange={(e) => setThankYouDraft(e.target.value)}
              className="mt-1.5 block w-full rounded-xl border border-outline-variant bg-surface p-3 text-body-md text-on-surface"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-body-sm text-on-surface-variant tabular-nums">
              {thankYouDraft.trim().length}/1,200 characters
              {data.hasPublishedMessage && data.publishedAt
                ? ` · Published ${formatDate(data.publishedAt)}`
                : ''}
            </span>
            <button
              type="submit"
              disabled={savingNote}
              className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 text-label-lg text-white hover:bg-primary disabled:opacity-50"
            >
              {savingNote ? 'Publishing…' : 'Save & publish note'}
            </button>
          </div>

          {noteStatus && (
            <p role="status" className="text-body-sm font-medium text-primary">
              {noteStatus}
            </p>
          )}
        </form>

        <div className="flex flex-col justify-center rounded-2xl border border-outline-variant bg-surface-container-low p-6 text-center">
          <p className="text-label-sm tracking-widest text-secondary uppercase">
            Live guest gallery preview
          </p>
          <div className="mt-4 rounded-2xl border border-outline-variant bg-white p-6 shadow-ambient">
            <p className="text-label-sm tracking-widest text-secondary uppercase">
              A note from the couple
            </p>
            <p className="mx-auto mt-2 max-w-md whitespace-pre-line font-display text-headline-md text-primary">
              {thankYouDraft.trim() || 'Write your thank-you message to preview it here.'}
            </p>
            {data.galleryEndAt && (
              <p className="mt-4 inline-block rounded-full bg-tertiary-fixed/60 px-3 py-1 text-label-sm text-on-tertiary-fixed">
                Available until {formatDate(data.galleryEndAt)}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 2. Email distribution composer */}
      <section className="space-y-4 rounded-2xl border border-outline-variant bg-white p-5 shadow-ambient">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-label-sm tracking-wider text-secondary uppercase">Step 2</p>
            <h2 className="font-display text-headline-md text-primary">
              Email private gallery link to guests
            </h2>
            <p className="mt-1 text-body-sm text-on-surface-variant">
              Emails send individually in batches of up to 50. Guests can browse all published
              albums — including functions they missed.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-label-sm">
            <span className="rounded-full bg-secondary-container/70 px-3 py-1 text-primary tabular-nums">
              {data.eligibleCount} eligible
            </span>
            {data.flaggedCount > 0 && (
              <span className="rounded-full bg-tertiary-fixed/70 px-3 py-1 text-on-tertiary-fixed tabular-nums">
                {data.flaggedCount} missing/invalid email
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-label-md text-on-surface-variant">
            Email subject
            <input
              type="text"
              required
              minLength={4}
              maxLength={140}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-body-md text-on-surface"
            />
          </label>

          <label className="block text-label-md text-on-surface-variant">
            Gallery link expiry date
            <input
              type="date"
              required
              value={expiresOn}
              max={maxDate || undefined}
              onChange={(e) => setExpiresOn(e.target.value)}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-body-md text-on-surface"
            />
          </label>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-2.5 text-body-sm text-on-surface">
          <input
            type="checkbox"
            checked={allowUpload}
            onChange={(e) => setAllowUpload(e.target.checked)}
            className="size-4 accent-primary"
          />
          <span>
            Allow guests to upload photos{' '}
            <span className="text-on-surface-variant">(reviewed before publishing)</span>
          </span>
        </label>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Recipient selection">
          <button
            type="button"
            aria-pressed={selectionMode === 'ALL'}
            onClick={() => setSelectionMode('ALL')}
            className={`min-h-10 cursor-pointer rounded-full px-4 text-label-md ${
              selectionMode === 'ALL'
                ? 'bg-primary-container text-white'
                : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            All families ({data.households.length})
          </button>
          <button
            type="button"
            aria-pressed={selectionMode === 'CUSTOM'}
            onClick={() => setSelectionMode('CUSTOM')}
            className={`min-h-10 cursor-pointer rounded-full px-4 text-label-md ${
              selectionMode === 'CUSTOM'
                ? 'bg-primary-container text-white'
                : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            Choose specific families
          </button>
        </div>

        {selectionMode === 'CUSTOM' && (
          <ul className="max-h-64 divide-y divide-outline-variant overflow-y-auto rounded-xl border border-outline-variant">
            {data.households.length === 0 ? (
              <li className="p-4 text-body-sm text-on-surface-variant">
                No guest families added yet. Add households in{' '}
                <Link href="/guests" className="text-primary underline">
                  Guest Management
                </Link>
                .
              </li>
            ) : (
              data.households.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(h.id)}
                      onChange={(e) => {
                        const next = new Set(selectedIds);
                        if (e.target.checked) next.add(h.id);
                        else next.delete(h.id);
                        setSelectedIds(next);
                      }}
                      className="size-4 accent-primary-container"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-label-lg text-primary">{h.name}</span>
                      <span className="block truncate text-body-sm text-on-surface-variant">
                        {h.email ?? h.issue}
                      </span>
                    </span>
                  </label>
                  <div className="flex shrink-0 gap-1.5">
                    {h.alreadySent && (
                      <span className="rounded-full bg-secondary-container/70 px-2.5 py-0.5 text-label-sm text-primary">
                        Sent
                      </span>
                    )}
                    {!h.eligible && (
                      <span className="rounded-full bg-tertiary-fixed/70 px-2.5 py-0.5 text-label-sm text-on-tertiary-fixed">
                        {h.issue}
                      </span>
                    )}
                  </div>
                </li>
              ))
            )}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy || data.isExpired || !targetHouseholdIds.length}
            onClick={() => void handlePreview()}
            className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 text-label-lg text-white hover:bg-primary disabled:opacity-50"
          >
            {busy ? 'Loading preview…' : 'Preview recipients & email'}
          </button>
        </div>

        {activeGalleryUrl && (
          <div className="space-y-3 rounded-xl border border-primary-fixed bg-surface p-4 text-body-sm">
            <p className="font-medium text-primary">
              Active link generated for this campaign (copy now — raw links are not stored):
            </p>
            <input
              type="text"
              readOnly
              value={activeGalleryUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-10 w-full rounded-xl border border-outline-variant bg-white px-3 text-body-sm"
            />
            <ShareLinkActions
              url={activeGalleryUrl}
              whatsAppMessage={`Thank you for celebrating ${weddingName}! View our wedding photos here:`}
              qrTitle={`${weddingName} Gallery`}
              qrSubtitle="Scan to view approved wedding albums and share your memories."
              filenamePrefix={`${weddingName}-gallery`}
            />
          </div>
        )}
      </section>

      {/* 3. Campaign history & batch delivery outcomes */}
      <section className="space-y-3 rounded-2xl border border-outline-variant bg-white p-5 shadow-ambient">
        <h2 className="font-display text-headline-md text-primary">
          Thank-you campaigns ({data.campaigns.length})
        </h2>
        {data.campaigns.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">
            No thank-you email campaigns sent yet. Previewing recipients never sends an email.
          </p>
        ) : (
          <ul className="space-y-3">
            {data.campaigns.map((campaign) => (
              <li
                key={campaign.campaignId}
                className="space-y-3 rounded-xl border border-outline-variant p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-label-sm ${statusPillClass(campaign.status ?? 'Pending')}`}
                      >
                        {campaign.status ?? 'Pending'}
                      </span>
                      <span className="text-body-sm text-on-surface-variant">
                        {formatDate(campaign.createdAt)} · {campaign.completedBatches}/
                        {campaign.batchCount} batches
                      </span>
                    </div>
                    <p className="text-body-sm text-primary tabular-nums">
                      {campaign.sent} sent · {campaign.pending} pending · {campaign.failed} failed ·{' '}
                      {campaign.skipped} skipped
                      {campaign.needsReviewCount ? ` · ${campaign.needsReviewCount} review` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void openRecipients(campaign.campaignId)}
                      className="min-h-9 cursor-pointer rounded-lg border border-outline-variant px-3 text-label-sm text-primary hover:bg-surface-container-low"
                    >
                      {recipientsForId === campaign.campaignId ? 'Hide list' : 'View recipients'}
                    </button>
                    {campaign.nextSequence !== null &&
                      activeCampaignId === campaign.campaignId &&
                      activeGalleryUrl && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSendNext(campaign)}
                          className="min-h-9 cursor-pointer rounded-lg bg-primary-container px-3 text-label-sm text-white hover:bg-primary disabled:opacity-50"
                        >
                          Send next batch
                        </button>
                      )}
                    {campaign.failed > 0 && (
                      <button
                        type="button"
                        disabled={busy || !data.senderConfigured}
                        onClick={() => void handleRetryFailed(campaign)}
                        className="min-h-9 cursor-pointer rounded-lg border border-error/40 px-3 text-label-sm text-error hover:bg-error-container/40 disabled:opacity-50"
                      >
                        Retry failed ({campaign.failed})
                      </button>
                    )}
                  </div>
                </div>

                {recipientsForId === campaign.campaignId && recipients && (
                  <div className="overflow-x-auto rounded-lg border border-outline-variant">
                    <table className="w-full text-left text-body-sm">
                      <thead className="bg-surface-container-low text-label-sm text-on-surface-variant">
                        <tr>
                          <th className="px-3 py-2">Family</th>
                          <th className="px-3 py-2">Batch</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant">
                        {recipients.map((row) => (
                          <tr key={`${row.householdId}-${row.sequence}`}>
                            <td className="px-3 py-2">
                              <div className="font-medium text-primary">{row.name}</div>
                              {row.email && (
                                <div className="text-on-surface-variant">{row.email}</div>
                              )}
                            </td>
                            <td className="px-3 py-2 tabular-nums">#{row.sequence}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-label-sm ${statusPillClass(row.status)}`}
                              >
                                {row.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-on-surface-variant">
                              {row.errorReason ?? (row.sentAt ? formatDate(row.sentAt) : '—')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Preview & confirm dialog */}
      <dialog
        ref={previewDialogRef}
        aria-labelledby="thanks-preview-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setPreview(null);
        }}
        onClose={() => {
          if (!busy && preview) setPreview(null);
        }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(38rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-outline-variant bg-surface p-0 text-on-surface shadow-dashboard open:flex open:flex-col backdrop:bg-primary/40"
      >
        {preview && (
          <>
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant bg-white px-5 py-4">
              <div>
                <p className="text-label-sm tracking-wider text-secondary uppercase">
                  Review before sending
                </p>
                <h2
                  id="thanks-preview-title"
                  className="font-display text-headline-md text-primary"
                >
                  Confirm thank-you campaign
                </h2>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPreview(null)}
                aria-label="Close"
                className="grid size-10 cursor-pointer place-items-center rounded-xl border border-outline-variant hover:bg-surface-container-low"
              >
                <span aria-hidden="true" className="symbol text-[20px]">
                  close
                </span>
              </button>
            </div>

            <div className="space-y-4 p-5 text-body-sm">
              <div className="rounded-xl border border-outline-variant bg-white p-4">
                <p className="text-label-sm text-secondary uppercase">Subject</p>
                <p className="mt-0.5 font-medium text-primary">{preview.subject}</p>
                <p className="mt-3 text-label-sm text-secondary uppercase">Message</p>
                <p className="mt-0.5 whitespace-pre-line text-on-surface-variant">
                  {preview.message}
                </p>
                <p className="mt-3 text-primary">
                  Albums ({preview.approvedPhotoCount} approved photos):{' '}
                  {preview.albumNames.join(', ') || 'None yet'}
                </p>
                <p className="mt-1 text-on-surface-variant">
                  Guest uploads:{' '}
                  <strong className="text-primary">
                    {preview.allowUpload ? 'Allowed (reviewed before publishing)' : 'View only'}
                  </strong>
                </p>
                {preview.galleryEndAt && (
                  <p className="mt-1 text-on-tertiary-fixed">
                    Gallery expiry shown to guests:{' '}
                    <strong>{formatDate(preview.galleryEndAt)}</strong>
                  </p>
                )}
              </div>

              <p className="text-primary">
                <strong>{preview.eligibleCount}</strong> eligible{' '}
                {preview.eligibleCount === 1 ? 'family' : 'families'} will receive an individual
                email in {Math.max(1, Math.ceil(preview.eligibleCount / 50))}{' '}
                {Math.ceil(preview.eligibleCount / 50) <= 1 ? 'batch' : 'batches'}.
              </p>

              {preview.excluded.length > 0 && (
                <div className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-3.5 text-on-tertiary-fixed">
                  <p className="font-medium">{preview.excluded.length} flagged and excluded:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {preview.excluded.slice(0, 8).map((ex) => (
                      <li key={ex.id}>
                        {ex.name} — {ex.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!data.senderConfigured && (
                <p
                  role="alert"
                  className="rounded-xl bg-error-container/70 p-3 text-on-error-container"
                >
                  Configure Resend or Gmail before confirming sends.
                </p>
              )}
            </div>

            <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-outline-variant bg-white px-5 py-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPreview(null)}
                className="min-h-11 cursor-pointer rounded-xl border border-outline-variant px-4 text-label-lg text-primary hover:bg-surface-container-low"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !preview.eligibleCount || !data.senderConfigured}
                onClick={() => void handleConfirmSend()}
                className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 text-label-lg text-white hover:bg-primary disabled:opacity-50"
              >
                {busy ? 'Sending batch 1…' : `Confirm & send (${preview.eligibleCount})`}
              </button>
            </div>
          </>
        )}
      </dialog>
    </GalleryShell>
  );
}
