import { useEffect, useRef, useState } from 'react';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import type { CampaignSummary, Delivery, InvitationPreview } from '@/modules/mail/preview.types';
import { dateLabel, when } from '@/modules/mail/format';

const panel = 'min-w-0 rounded-xl border border-outline-variant bg-white shadow-sm';
const label = 'text-label-md text-on-surface-variant';
const action =
  'min-h-11 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50';
async function getPreview(ids: string[], signal?: AbortSignal): Promise<InvitationPreview> {
  const csrf = await teamCsrfToken();
  const response = await fetch('/api/v1/invitations/preview', {
    method: 'POST',
    signal: signal ?? null,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify({ purpose: 'INVITATION', householdIds: ids }),
  });
  if (!response.ok) throw new Error('Could not review invitations');
  return (await response.json()).data;
}

async function postMail(path: string, body: object, csrf: string): Promise<CampaignSummary> {
  const response = await fetch('/api/v1/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) {
    if (response.status < 500)
      throw new SendError(payload.error?.message || 'Review your invitation again.');
    throw new Error();
  }
  return payload.data;
}
class SendError extends Error {}
function deliveryMessage(status: Delivery['status'], provider: Delivery['provider']) {
  const name = provider === 'gmail' ? 'Gmail' : 'Resend';
  const messages: Record<Delivery['status'], string> = {
    Sent: name + ' accepted this invitation. Inbox delivery is unconfirmed.',
    Failed: 'The email could not be sent. Check the recipient and sender settings.',
    Pending: 'This invitation is queued. Resume to send it.',
    Sending: 'Sending is in progress. Refresh the invitations page to check the result.',
    'Needs review': 'The outcome is uncertain. Check ' + name + ' before sending again.',
    Skipped: 'Details changed before sending. Go back and review a fresh invitation.',
  };
  return messages[status];
}

export function InvitationReview({
  ids,
  onBack,
  previous,
  onResult,
  onCampaign,
}: {
  ids: string[];
  onBack: () => void;
  previous: Delivery | undefined;
  onResult: (id: string, result: Delivery) => void;
  onCampaign?: (summary: CampaignSummary) => void;
}) {
  const single = ids.length === 1;
  const [data, setData] = useState<InvitationPreview>();
  const [recipient, setRecipient] = useState('');
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const [checking, setChecking] = useState(false);
  const [campaignResult, setCampaignResult] = useState<CampaignSummary | null>(null);
  const pauseRef = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    title.current?.focus();
    window.scrollTo({ top: 0 });
    getPreview(ids, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError('Could not load the preview. Your selection is still here.');
      });
    return () => controller.abort();
  }, [ids, attempt]);

  const outcome =
    single &&
    previous &&
    (previous.campaignId === data?.campaignId ||
      ['Needs review', 'Sending'].includes(previous.status))
      ? previous.status
      : undefined;
  const locked = !!outcome && outcome !== 'Pending';
  async function confirm() {
    if (!data || checking || (campaignResult && campaignResult.nextSequence === null)) return;
    setError('');
    setChecking(true);
    pauseRef.current = false;
    try {
      const csrf = await teamCsrfToken();
      let result = await postMail(
        'invitations/send',
        { purpose: 'INVITATION', campaignId: data.campaignId, householdIds: ids },
        csrf,
      );
      setCampaignResult(result);
      onCampaign?.(result);

      if (single) {
        if (result.nextSequence === 1) {
          result = await postMail('mail/' + data.campaignId + '/next', { sequence: 1 }, csrf);
          setCampaignResult(result);
          onCampaign?.(result);
        }
        if (result.status) {
          onResult(ids[0]!, {
            campaignId: result.campaignId,
            provider: result.provider,
            status: result.status,
            ...(result.sentAt && { sentAt: result.sentAt }),
          });
        }
        return;
      }

      // Multi-family campaign: process batches of up to 50 sequentially until finished or paused.
      while (result.nextSequence !== null && !pauseRef.current) {
        result = await postMail(
          'mail/' + data.campaignId + '/next',
          { sequence: result.nextSequence },
          csrf,
        );
        setCampaignResult(result);
        onCampaign?.(result);
      }
    } catch (err) {
      setError(
        err instanceof SendError
          ? err.message
          : 'Could not confirm the result. Refresh Invitations to check saved progress before continuing.',
      );
    } finally {
      setChecking(false);
      pauseRef.current = false;
    }
  }
  const family = data?.recipients.find((item) => item.id === recipient) ?? data?.recipients[0];
  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="rounded-full bg-secondary-container px-3 py-1 text-label-md text-primary">
            Step 2 of 2
          </span>
          <h2 ref={title} tabIndex={-1} className="mt-3 font-display text-headline-lg outline-none">
            Review your invitation
          </h2>
        </div>
        <p className="text-body-md text-on-surface-variant">
          {single
            ? 'Check the address and invitation before sending one real email.'
            : 'Confirmed selections send in resumable batches of up to 50 individual emails.'}
        </p>
      </div>
      {!data ? (
        <div className="space-y-4">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button
                className={action}
                onClick={() => {
                  setError('');
                  retry(attempt + 1);
                }}
              >
                Try again
              </button>
            </>
          ) : (
            <p role="status">Checking families and functions…</p>
          )}
          <button className={action} onClick={onBack}>
            Back
          </button>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-12">
          {family && (
            <section className={panel + ' space-y-5 p-4 sm:p-6 xl:col-span-5'}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-4">
                <h3 className="text-title-md">Invitation details</h3>
                <button
                  disabled={checking}
                  onClick={onBack}
                  className="cursor-pointer text-label-lg text-primary hover:underline"
                >
                  Edit selection
                </button>
              </div>
              <label className="block text-label-lg">
                Recipient preview
                <select
                  className="mt-2 block min-h-11 w-full truncate rounded-xl border border-outline-variant bg-surface px-3 text-body-md"
                  value={family.id}
                  onChange={(e) => setRecipient(e.target.value)}
                >
                  {data.recipients.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} — {person.email}
                    </option>
                  ))}
                </select>
              </label>
              <dl className="space-y-4">
                {[
                  ['Wording style', family.greeting ? 'Personalised' : 'General'],
                  ['Email subject', data.subject],
                  ['Couple names', data.weddingName],
                  ['Wedding date', dateLabel(data.weddingDate)],
                ].map(([key, value]) => (
                  <div key={key}>
                    <dt className={label}>{key}</dt>
                    <dd className="mt-1 text-body-md">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="hidden border-t border-outline-variant pt-4 sm:block">
                <h4 className="text-label-lg">Selected wedding functions</h4>
                {family.functions.map((event) => (
                  <div key={event.id} className="mt-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-label-lg">{event.name}</p>
                      <p className="text-body-sm">{when(event)}</p>
                    </div>
                    <span className="rounded-full bg-secondary-container px-2 py-1 text-label-sm">
                      Included
                    </span>
                  </div>
                ))}
                <h4 className="mt-6 text-label-lg">Invitation message</h4>
                <p className="mt-2 text-body-md text-on-surface-variant">{data.message}</p>
              </div>
            </section>
          )}
          <div className={'min-w-0 space-y-5 ' + (family ? 'xl:col-span-7' : 'xl:col-span-12')}>
            {family && (
              <section className={panel + ' overflow-hidden'}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-surface-container-low px-5 py-3 text-label-md">
                  <span>
                    <span aria-hidden="true" className="mr-2 tracking-widest text-outline">
                      •••
                    </span>
                    Live email preview
                  </span>
                  <span className="text-secondary">Assigned functions only</span>
                </div>
                <div className="bg-surface p-3 sm:p-6">
                  <article
                    aria-label="Invitation email"
                    className="mx-auto max-w-lg rounded-xl border border-outline-variant bg-white p-5 text-center shadow-sm sm:p-8"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 130 28"
                      className="mx-auto mb-4 h-7 fill-none stroke-secondary"
                      strokeWidth="1.4"
                    >
                      <path d="M0 15H42M88 15H130M65 24Q53 24 53 10Q65 10 65 24Q77 24 77 10Q65 10 65 24M59 11Q60 5 65 2Q70 5 71 11" />
                    </svg>
                    <p className="text-label-sm tracking-widest text-secondary uppercase">
                      Wedding invitation
                    </p>
                    <h3 className="my-2 font-display text-headline-lg text-primary">
                      {data.weddingName}
                    </h3>
                    <p className="mb-6 text-body-sm">{dateLabel(data.weddingDate)}</p>
                    {family.greeting && <p className="mb-3 text-title-md">{family.greeting}</p>}
                    <p className="text-body-md leading-relaxed text-on-surface-variant">
                      {data.message}
                    </p>
                    <h4 className="mt-6 border-t border-outline-variant pt-5 text-label-lg text-primary">
                      Your invited celebrations
                    </h4>
                    {family.functions.map((event) => (
                      <div key={event.id} className="mt-4">
                        <p className="text-label-lg">{event.name}</p>
                        <p className="mt-1 text-body-sm text-on-surface-variant">{when(event)}</p>
                      </div>
                    ))}
                    {family.functions.some((event) => event.localTime) && (
                      <p className="mt-3 text-body-sm">Times in {data.timeZone}</p>
                    )}
                    <span className="mt-6 inline-block rounded-xl bg-primary-container px-5 py-3 text-label-lg text-white">
                      View invitation &amp; RSVP
                    </span>
                  </article>
                </div>
              </section>
            )}
            <section aria-label="Recipient summary" className={panel + ' space-y-4 p-5'}>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-label-lg">
                <span>Selected families · {data.eligibleCount + data.excluded.length}</span>
                <span className="text-secondary">Eligible · {data.eligibleCount}</span>
                <span>Excluded · {data.excluded.length}</span>
              </div>
              {data.excluded.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-label-lg text-primary">
                    View excluded ({data.excluded.length})
                  </summary>
                  <ul className="mt-3 divide-y divide-outline-variant">
                    {data.excluded.map((item) => (
                      <li key={item.id} className="py-2 text-body-sm">
                        {item.name} — {item.reason}
                      </li>
                    ))}
                  </ul>
                  <p className="text-body-sm">
                    Go back to edit the family or its assigned functions.
                  </p>
                </details>
              )}
              <p className="rounded-xl bg-primary-fixed/30 p-3 text-body-sm text-primary">
                Each family will receive a unique private invitation link. Anyone with the link can
                reply on their behalf.
              </p>
              {error && (
                <p role="alert" className="text-error">
                  {error}
                </p>
              )}
              {single && family && (
                <p className="text-body-md">
                  To <strong>{family.email}</strong>
                  {data.provider && <> via {data.provider === 'gmail' ? 'Gmail' : 'Resend'}</>}
                  {data.provider === null && !locked && (
                    <span className="block text-error">
                      Email sending is unavailable for this account. Check the sender configuration.
                    </span>
                  )}
                </p>
              )}
              {single &&
                typeof window !== 'undefined' &&
                ['localhost', '127.0.0.1'].includes(window.location.hostname) && (
                  <p className="text-body-sm">
                    Local test only. The RSVP link opens on this computer while the app is running.
                  </p>
                )}
              {outcome && (
                <p role="status" className="text-label-lg">
                  {deliveryMessage(outcome, previous?.provider)}
                </p>
              )}
              {!single && campaignResult && (
                <div
                  role="status"
                  className="rounded-xl bg-secondary-container/50 p-3 text-body-sm text-primary"
                >
                  <p className="font-semibold">
                    Batch {campaignResult.completedBatches} of {campaignResult.batchCount} ·{' '}
                    {campaignResult.sent} sent, {campaignResult.pending} pending,{' '}
                    {campaignResult.failed} failed, {campaignResult.skipped} skipped
                    {campaignResult.needsReviewCount > 0
                      ? `, ${campaignResult.needsReviewCount} needs review`
                      : ''}
                  </p>
                  {campaignResult.nextSequence !== null && !checking && (
                    <p className="mt-1">
                      Paused cleanly. Resume here or anytime from the Email campaigns section.
                    </p>
                  )}
                </div>
              )}
              <div className="flex flex-wrap justify-between gap-2">
                <button className={action} disabled={checking} onClick={onBack}>
                  Back
                </button>
                <div className="flex flex-wrap gap-2">
                  {!single && checking && (
                    <button
                      type="button"
                      className={action}
                      onClick={() => {
                        pauseRef.current = true;
                      }}
                    >
                      Pause after current batch
                    </button>
                  )}
                  <button
                    className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white disabled:cursor-default disabled:opacity-60"
                    disabled={
                      checking ||
                      locked ||
                      !data.eligibleCount ||
                      data.provider === null ||
                      Boolean(!single && campaignResult && campaignResult.nextSequence === null)
                    }
                    onClick={confirm}
                  >
                    {checking
                      ? single
                        ? 'Sending…'
                        : 'Sending batch…'
                      : single
                        ? locked
                          ? outcome
                          : outcome === 'Pending'
                            ? 'Resume send'
                            : 'Confirm & send'
                        : campaignResult
                          ? campaignResult.nextSequence !== null
                            ? 'Resume send'
                            : 'Campaign complete'
                          : 'Confirm & send (' + data.eligibleCount + ')'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
