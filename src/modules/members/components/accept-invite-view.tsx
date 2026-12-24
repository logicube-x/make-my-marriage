'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { notifySessionChange } from '@/modules/auth/components/session-sync';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';

const pendingTokenKey = 'mmm_pending_team_invite';

function readStoredToken() {
  try {
    return window.sessionStorage.getItem(pendingTokenKey);
  } catch {
    return null;
  }
}

function storeToken(value: string) {
  try {
    window.sessionStorage.setItem(pendingTokenKey, value);
  } catch {
    // Ignore storage errors (private browsing / restricted storage).
  }
}

function clearStoredToken() {
  try {
    window.sessionStorage.removeItem(pendingTokenKey);
  } catch {
    // Ignore storage errors.
  }
}

export function AcceptInviteView({
  signedIn,
  userEmail,
}: {
  signedIn: boolean;
  userEmail: string | null;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [checkedHash, setCheckedHash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');

  useEffect(() => {
    const hash = window.location.hash;
    const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const extracted = params.get('token');
    if (hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (extracted) {
      storeToken(extracted);
      setToken(extracted);
    } else {
      setToken(readStoredToken());
    }
    setCheckedHash(true);
  }, []);

  async function accept() {
    if (!token || busy) return;
    setBusy(true);
    setError('');
    setErrorCode('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch('/api/v1/team/accept', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ token }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: { code?: string; message?: string };
      };
      if (!response.ok) {
        const code = payload.error?.code ?? '';
        if (code === 'INVITE_INVALID' || code === 'INVITE_USED') {
          clearStoredToken();
        }
        setErrorCode(code);
        setError(payload.error?.message ?? 'Could not accept this invitation.');
        return;
      }
      clearStoredToken();
      notifySessionChange();
      window.location.replace('/onboarding');
    } catch {
      setError('Connection failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function switchAccount() {
    if (switching) return;
    setSwitching(true);
    setError('');
    try {
      if (token) storeToken(token);
      const csrf = await teamCsrfToken();
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({}),
      });
      notifySessionChange();
      window.location.replace('/login');
    } catch {
      setError('Could not sign out right now. Please try again.');
      setSwitching(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center bg-surface p-6">
      <div className="rounded-2xl border border-outline-variant bg-white p-6 shadow-dashboard sm:p-8">
        <p className="text-label-sm tracking-wider text-secondary uppercase">Team invitation</p>
        <h1 className="mt-1 font-display text-headline-lg text-primary">Join wedding workspace</h1>

        {!checkedHash ? (
          <p className="mt-4 text-body-md text-on-surface-variant">Checking invitation link…</p>
        ) : !token ? (
          <div className="mt-4 space-y-4">
            <p role="alert" className="text-body-md text-error">
              This invitation link is missing its token. Open the full link sent to you.
            </p>
            <Link
              href="/onboarding"
              className="inline-flex min-h-10 items-center rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low"
            >
              Go to dashboard
            </Link>
          </div>
        ) : !signedIn ? (
          <div className="mt-4 space-y-4">
            <p className="text-body-md text-on-surface-variant">
              Sign in or create an account with the exact invited email address, then return to this
              page to accept your invitation.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                onClick={() => storeToken(token)}
                className="inline-flex min-h-11 items-center rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                onClick={() => storeToken(token)}
                className="inline-flex min-h-11 items-center rounded-xl border border-outline-variant px-5 py-2.5 text-label-lg text-primary hover:bg-surface-container-low"
              >
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-body-md text-on-surface-variant">
              You are signed in as <strong>{userEmail}</strong>. Accept this single-use invitation
              to join the shared wedding workspace.
            </p>
            {error && (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-error/30 bg-error-container/60 p-3.5 text-body-sm text-on-error-container"
              >
                <p>{error}</p>
                {errorCode === 'EMAIL_MISMATCH' && (
                  <button
                    type="button"
                    disabled={switching}
                    onClick={switchAccount}
                    className="cursor-pointer font-semibold underline underline-offset-4 disabled:opacity-60"
                  >
                    {switching ? 'Signing out…' : 'Sign out and switch account'}
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              disabled={busy || switching}
              onClick={accept}
              className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary disabled:opacity-60"
            >
              {busy ? 'Joining…' : 'Accept invitation'}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
