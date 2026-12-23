'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

// Using the same channel to send and listen excludes the tab already navigating.
let channel: BroadcastChannel | undefined;

export function notifySessionChange() {
  channel?.postMessage('changed');
}

export function SessionSync({ authForm = false }: { authForm?: boolean }) {
  const router = useRouter();

  useEffect(() => {
    let pending: AbortController | undefined;

    async function recheck() {
      if (!authForm) {
        router.refresh();
        return;
      }

      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await fetch('/api/v1/auth/me', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (response.status === 200 && !controller.signal.aborted) {
          window.location.replace('/account');
        }
      } catch {
        // Keep the form intact on network failure. The next activation will retry.
      }
    }

    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('mmm-team-session');
      channel.onmessage = recheck;
    }

    function onVisible() {
      // A suspended or still-hydrating tab can miss the broadcast.
      if (document.visibilityState === 'visible') void recheck();
    }

    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) void recheck();
    }

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      pending?.abort();
      channel?.close();
      channel = undefined;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [authForm, router]);

  return null;
}
