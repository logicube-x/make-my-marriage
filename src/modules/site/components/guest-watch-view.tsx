'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatEventDate } from '@/modules/events/event-time';
import type { GuestStreamData } from '@/modules/site/site.types';

export function GuestWatchView() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stream, setStream] = useState<GuestStreamData | null>(null);
  const pendingExchangeRef = useRef<Promise<{ ok: true } | { ok: false; message: string }> | null>(
    null,
  );

  const load = useCallback(async (rawHash: string, isActive: () => boolean) => {
    const params = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash);
    const token = params.get('token');
    if (rawHash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (token) {
      setLoading(true);
      const exchangePromise = (async (): Promise<{ ok: true } | { ok: false; message: string }> => {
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
            message: payload.error?.message ?? 'This stream link is invalid, expired, or revoked.',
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
            setError(result.message);
            setStream(null);
            setLoading(false);
          }
          return;
        }
        if (isActive()) pendingExchangeRef.current = null;
      }

      if (!isActive()) return;
      const response = await fetch('/api/v1/guest/stream', { cache: 'no-store' });
      const payload = (await response.json().catch(() => ({}))) as {
        data?: GuestStreamData;
        error?: { message?: string };
      };
      if (!isActive()) return;
      if (!response.ok || !payload.data) {
        setError(payload.error?.message ?? 'This stream link is invalid, expired, or revoked.');
        setStream(null);
        return;
      }
      setStream(payload.data);
      setError('');
    } catch {
      if (isActive()) setError('Connection failed. Please reopen your stream link.');
    } finally {
      if (isActive()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void load(window.location.hash, () => active);

    function onHashChange() {
      if (window.location.hash) {
        void load(window.location.hash, () => active);
      }
    }
    window.addEventListener('hashchange', onHashChange);
    return () => {
      active = false;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [load]);

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-surface p-6 text-center">
        <p className="text-body-md text-on-surface-variant">Opening live stream…</p>
      </main>
    );
  }

  if (error || !stream) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-surface p-6">
        <div className="rounded-2xl border border-outline-variant bg-white p-6 text-center shadow-dashboard sm:p-8">
          <h1 className="font-display text-headline-md text-primary">Stream unavailable</h1>
          <p role="alert" className="mt-2 text-body-md text-on-surface-variant">
            {error || 'Open the private live stream link sent to you.'}
          </p>
        </div>
      </main>
    );
  }

  const coupleNames = [stream.couple.brideName, stream.couple.groomName]
    .filter(Boolean)
    .join(' & ');

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-surface p-6">
      <div className="rounded-2xl border border-outline-variant bg-white p-6 text-center shadow-dashboard sm:p-8">
        <p className="text-label-sm font-semibold tracking-widest text-primary-container uppercase">
          Live Stream
        </p>
        <h1 className="mt-2 font-display text-headline-lg text-primary">
          {coupleNames || 'Wedding celebration'}
        </h1>
        {stream.weddingDate && (
          <p className="mt-1 text-body-sm text-on-surface-variant">
            {formatEventDate(stream.weddingDate)}
          </p>
        )}

        {stream.enabled ? (
          <div className="mt-6 space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container/70 px-3 py-1 text-label-sm font-semibold text-primary">
              <span aria-hidden="true" className="size-2 rounded-full bg-primary-container" />
              Watch live on YouTube
            </span>
            <a
              href={stream.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary-container px-5 py-3 text-label-lg text-white hover:bg-primary"
            >
              Watch on YouTube ↗
            </a>
            <p className="text-body-sm text-on-surface-variant">
              Opens in YouTube. No Make My Marriage account required.
            </p>
          </div>
        ) : (
          <p className="mt-6 rounded-xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
            The live stream is not active right now. Check back closer to the ceremony.
          </p>
        )}
      </div>
    </main>
  );
}
