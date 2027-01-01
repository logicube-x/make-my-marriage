'use client';

import { guestCardAction } from '@/modules/invitation-design/design.actions';
import { CardView } from '@/modules/invitation-design/components/card-view';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatEventDate, formatEventTime, shortZoneLabel } from '@/modules/events/event-time';
import type {
  GuestInvitationData,
  GuestReplyChoice,
  RsvpAnswer,
} from '@/modules/households/household.types';
import { siteTemplateMeta, siteThemeMeta } from '@/modules/site/site-themes';
import type { GuestSiteData, GuestStreamData } from '@/modules/site/site.types';

async function guestCsrfToken(): Promise<
  { ok: true; token: string } | { ok: false; status: number; message: string }
> {
  const response = await fetch('/api/v1/auth/csrf?scope=GUEST', { cache: 'no-store' });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: { token?: string };
    error?: { message?: string };
  };
  if (!response.ok || !payload.data?.token) {
    return {
      ok: false,
      status: response.status,
      message:
        response.status === 401
          ? 'Your invitation link expired or was replaced. Open the latest link sent to you.'
          : (payload.error?.message ?? 'Could not verify your invitation session.'),
    };
  }
  return { ok: true, token: payload.data.token };
}

type EventFeedback = { text: string; tone: 'success' | 'error' };

const statusBadges: Record<RsvpAnswer, { label: string; className: string }> = {
  YES: { label: 'Attending', className: 'bg-secondary-container/70 text-primary' },
  NO: { label: 'Not attending', className: 'bg-surface-container-high text-on-surface-variant' },
  PENDING: { label: 'Awaiting response', className: 'bg-tertiary-fixed/50 text-on-tertiary-fixed' },
};

export function GuestInviteView() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [designerCard, setDesignerCard] =
    useState<Awaited<ReturnType<typeof guestCardAction>>>(null);
  const [invitation, setInvitation] = useState<GuestInvitationData | null>(null);
  const [site, setSite] = useState<GuestSiteData | null>(null);
  const [stream, setStream] = useState<GuestStreamData | null>(null);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [eventMessage, setEventMessage] = useState<Record<string, EventFeedback>>({});
  const pendingExchangeRef = useRef<Promise<{ ok: true } | { ok: false; message: string }> | null>(
    null,
  );

  const loadInvitation = useCallback(async () => {
    const [response, customCard, siteRes, streamRes] = await Promise.all([
      fetch('/api/v1/guest/invitation', { cache: 'no-store' }),
      guestCardAction().catch(() => null),
      fetch('/api/v1/guest/site', { cache: 'no-store' }).catch(() => null),
      fetch('/api/v1/guest/stream', { cache: 'no-store' }).catch(() => null),
    ]);
    const payload = (await response.json().catch(() => ({}))) as {
      data?: GuestInvitationData;
      error?: { message?: string };
    };
    if (!response.ok || !payload.data) {
      setError(
        payload.error?.message ?? 'This invitation link is invalid, expired, or has been replaced.',
      );
      setInvitation(null);
      setSite(null);
      setStream(null);
      return;
    }
    setDesignerCard(customCard);
    setInvitation(payload.data);
    if (siteRes?.ok) {
      const siteJson = (await siteRes.json().catch(() => ({}))) as { data?: GuestSiteData };
      setSite(siteJson.data ?? null);
    } else {
      setSite(null);
    }
    if (streamRes?.ok) {
      const streamJson = (await streamRes.json().catch(() => ({}))) as { data?: GuestStreamData };
      setStream(streamJson.data ?? null);
    } else {
      setStream(null);
    }
    setError('');
    setEventMessage({});
  }, []);

  const exchangeAndLoad = useCallback(
    async (rawHash: string, isActive: () => boolean) => {
      const params = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash);
      const token = params.get('token');
      if (rawHash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      if (token) {
        setLoading(true);
        const exchangePromise = (async (): Promise<
          { ok: true } | { ok: false; message: string }
        > => {
          const exchange = await fetch('/api/v1/guest/exchange', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ token }),
          });
          if (!exchange.ok) {
            const payload = (await exchange.json().catch(() => ({}))) as {
              error?: { message?: string };
            };
            return {
              ok: false,
              message:
                payload.error?.message ??
                'This invitation link is invalid, expired, or has been replaced.',
            };
          }
          return { ok: true };
        })();
        pendingExchangeRef.current = exchangePromise;
      }

      try {
        if (pendingExchangeRef.current) {
          const result = await pendingExchangeRef.current;
          if (!result.ok) {
            if (isActive()) {
              setInvitation(null);
              setError(result.message);
              setLoading(false);
            }
            return;
          }
          if (isActive()) pendingExchangeRef.current = null;
        }
        if (isActive()) await loadInvitation();
      } catch {
        if (isActive()) setError('Connection failed. Please reopen your invitation link.');
      } finally {
        if (isActive()) setLoading(false);
      }
    },
    [loadInvitation],
  );

  useEffect(() => {
    let active = true;
    void exchangeAndLoad(window.location.hash, () => active);

    function onHashChange() {
      if (window.location.hash) {
        void exchangeAndLoad(window.location.hash, () => active);
      }
    }
    window.addEventListener('hashchange', onHashChange);
    return () => {
      active = false;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [exchangeAndLoad]);

  async function submitReply(eventId: string, answer: GuestReplyChoice, rev: number) {
    if (busyEventId) return;
    setBusyEventId(eventId);
    setEventMessage((prev) => {
      const next = { ...prev };
      delete next[eventId];
      return next;
    });
    try {
      const csrf = await guestCsrfToken();
      if (!csrf.ok) {
        setEventMessage((prev) => ({
          ...prev,
          [eventId]: { text: csrf.message, tone: 'error' },
        }));
        return;
      }
      const response = await fetch(`/api/v1/guest/rsvp/${eventId}`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf.token,
        },
        body: JSON.stringify({ answer, rev }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        data?: { eventId: string; answer: RsvpAnswer; rev: number; answeredAt?: string };
        error?: {
          code?: string;
          message?: string;
          currentAnswer?: RsvpAnswer;
          currentRev?: number;
        };
      };
      if (
        response.status === 409 &&
        payload.error?.currentAnswer &&
        payload.error.currentRev !== undefined
      ) {
        setInvitation((current) =>
          current
            ? {
                ...current,
                events: current.events.map((ev) =>
                  ev.eventId === eventId
                    ? {
                        ...ev,
                        answer: payload.error!.currentAnswer!,
                        rev: payload.error!.currentRev!,
                      }
                    : ev,
                ),
              }
            : current,
        );
        setEventMessage((prev) => ({
          ...prev,
          [eventId]: {
            text: 'Reply was updated elsewhere. Showing the latest saved answer.',
            tone: 'error',
          },
        }));
        return;
      }
      if (!response.ok || !payload.data) {
        setEventMessage((prev) => ({
          ...prev,
          [eventId]: {
            text: payload.error?.message ?? 'Could not save your reply. Please try again.',
            tone: 'error',
          },
        }));
        return;
      }
      const saved = payload.data;
      setInvitation((current) =>
        current
          ? {
              ...current,
              events: current.events.map((ev) =>
                ev.eventId === eventId
                  ? {
                      ...ev,
                      answer: saved.answer,
                      rev: saved.rev,
                      ...(saved.answeredAt && { answeredAt: saved.answeredAt }),
                    }
                  : ev,
              ),
            }
          : current,
      );
      setEventMessage((prev) => ({
        ...prev,
        [eventId]: { text: 'Reply saved.', tone: 'success' },
      }));
    } catch {
      setEventMessage((prev) => ({
        ...prev,
        [eventId]: { text: 'Connection interrupted. Please try again.', tone: 'error' },
      }));
    } finally {
      setBusyEventId(null);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center bg-surface p-6 text-center">
        <p className="text-body-md text-on-surface-variant">Opening your wedding invitation…</p>
      </main>
    );
  }

  if (error || !invitation) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center bg-surface p-6">
        <div className="rounded-2xl border border-outline-variant bg-white p-6 text-center shadow-dashboard sm:p-8">
          <h1 className="font-display text-headline-md text-primary">Invitation unavailable</h1>
          <p role="alert" className="mt-2 text-body-md text-on-surface-variant">
            {error || 'Open the private invitation link sent to your email.'}
          </p>
        </div>
      </main>
    );
  }

  const published = site?.published;
  const themeStyle = siteThemeMeta[published?.theme ?? 'forest'];
  const templateStyle = siteTemplateMeta[published?.templateKey ?? 'classic'];
  const coupleSource =
    published?.couple.brideName || published?.couple.groomName
      ? published.couple
      : invitation.couple;
  const coupleNames = [coupleSource.brideName, coupleSource.groomName].filter(Boolean).join(' & ');
  const zone = shortZoneLabel(invitation.timeZone);
  const introText =
    invitation.cardStyle === 'NAMED' && invitation.contactName
      ? `Dear ${invitation.contactName}, ${published?.intro || 'we would be honoured to celebrate with you.'}`
      : published?.intro || 'We would be honoured to celebrate with you.';

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 bg-surface p-5 sm:p-8">
      {designerCard ? (
        <header>
          <h1 className="sr-only">{coupleNames || 'Wedding invitation'}</h1>
          <CardView {...designerCard} />
        </header>
      ) : (
        <header
          className={`overflow-hidden rounded-2xl shadow-sm ${themeStyle.headerClass} ${templateStyle.alignClass} ${
            published?.templateKey === 'royal' ? `border-2 ${themeStyle.frameClass}` : ''
          }`}
        >
          {site?.heroUrl && (
            <div className="aspect-[16/9] w-full overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={site.heroUrl}
                alt={coupleNames ? `${coupleNames} wedding photo` : 'Wedding hero photo'}
                className="h-full w-full object-cover"
              />
            </div>
          )}
          <div className="p-6 sm:p-8">
            <p className={`text-label-sm tracking-widest uppercase ${themeStyle.eyebrowClass}`}>
              Wedding Invitation
            </p>
            <h1 className="mt-2 font-display text-headline-lg">{coupleNames || 'Join us'}</h1>
            {invitation.weddingDate && (
              <p className={`mt-1 text-body-md ${themeStyle.subtextClass}`}>
                {formatEventDate(invitation.weddingDate)}
              </p>
            )}
            <p className={`mt-3 whitespace-pre-line text-body-sm ${themeStyle.subtextClass}`}>
              {introText}
            </p>
          </div>
        </header>
      )}

      {stream?.enabled && (
        <section
          aria-label="Live stream"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary-fixed bg-secondary-container/50 p-5 shadow-ambient"
        >
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-label-sm font-semibold tracking-wider text-primary uppercase">
              <span aria-hidden="true" className="size-2 rounded-full bg-primary-container" />
              Watch live
            </p>
            <p className="mt-1 text-body-sm text-primary">
              Join the ceremony live on YouTube. No account required.
            </p>
          </div>
          <a
            href={stream.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
          >
            Watch on YouTube ↗
          </a>
        </section>
      )}

      <section aria-label="Your invited functions" className="space-y-4">
        {designerCard && (
          <h2 className="font-display text-3xl text-primary">Kindly respond for your family</h2>
        )}
        {invitation.events.map((ev) => {
          const badge = statusBadges[ev.answer];
          const busy = busyEventId === ev.eventId;
          const feedback = eventMessage[ev.eventId];
          return (
            <article
              key={ev.eventId}
              className="rounded-2xl border border-outline-variant bg-white p-5 shadow-ambient"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-headline-md text-primary">{ev.name}</h2>
                <span className={`rounded-full px-2.5 py-1 text-label-sm ${badge.className}`}>
                  {badge.label}
                </span>
              </div>

              <div className="mt-3 space-y-1 text-body-sm text-on-surface-variant">
                {ev.localDate ? (
                  <p>
                    {formatEventDate(ev.localDate)}
                    {ev.localTime ? ` · ${formatEventTime(ev.localTime)} ${zone}` : ''}
                  </p>
                ) : (
                  <p>Date to be confirmed</p>
                )}
                {ev.venue?.name && <p className="font-medium text-primary">{ev.venue.name}</p>}
                {ev.venue?.address && <p>{ev.venue.address}</p>}
                {ev.venue?.landmark && <p>Landmark: {ev.venue.landmark}</p>}
                {ev.description && <p className="pt-1">{ev.description}</p>}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={ev.answer === 'YES'}
                  onClick={() => submitReply(ev.eventId, 'YES', ev.rev)}
                  className={`min-h-11 cursor-pointer rounded-xl border px-3 py-2 text-label-lg transition-colors disabled:opacity-60 ${
                    ev.answer === 'YES'
                      ? 'border-primary-container bg-primary-container text-white'
                      : 'border-outline-variant bg-white text-primary hover:bg-surface-container-low'
                  }`}
                >
                  Attending
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={ev.answer === 'NO'}
                  onClick={() => submitReply(ev.eventId, 'NO', ev.rev)}
                  className={`min-h-11 cursor-pointer rounded-xl border px-3 py-2 text-label-lg transition-colors disabled:opacity-60 ${
                    ev.answer === 'NO'
                      ? 'border-on-surface-variant bg-on-surface-variant text-white'
                      : 'border-outline-variant bg-white text-primary hover:bg-surface-container-low'
                  }`}
                >
                  Not attending
                </button>
              </div>

              {feedback && (
                <p
                  role={feedback.tone === 'error' ? 'alert' : 'status'}
                  className={`mt-2.5 text-body-sm ${feedback.tone === 'error' ? 'text-error' : 'text-secondary'}`}
                >
                  {feedback.text}
                </p>
              )}
            </article>
          );
        })}
      </section>

      {published?.thankYou && (
        <section
          aria-label="Thank you note"
          className="rounded-2xl border border-outline-variant bg-white p-5 text-center shadow-ambient"
        >
          <p className="text-label-sm font-semibold tracking-widest text-primary-container uppercase">
            Thank you
          </p>
          <p className="mt-2 whitespace-pre-line text-body-sm text-on-surface-variant">
            {published.thankYou}
          </p>
        </section>
      )}

      <footer className="pb-6 text-center text-body-sm text-on-surface-variant">
        You can update your reply anytime before the wedding. No account required.
      </footer>
    </main>
  );
}
