'use client';

import { useState } from 'react';
import { notifySessionChange } from '@/modules/auth/components/session-sync';

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function logout() {
    if (busy) return;
    setError(false);
    setBusy(true);
    try {
      const csrf = await fetch('/api/v1/auth/csrf?scope=TEAM', { cache: 'no-store' });
      if (csrf.status !== 401) {
        if (!csrf.ok) throw new Error();
        const { data } = await csrf.json();
        const response = await fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': data.token },
          body: '{}',
        });
        if (response.status !== 204 && response.status !== 401) throw new Error();
      }
      notifySessionChange();
      window.location.replace('/');
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <div className={compact ? 'relative' : undefined}>
      <button
        type="button"
        disabled={busy}
        onClick={logout}
        className={
          compact
            ? 'min-h-10 cursor-pointer rounded-xl border border-outline-variant px-2.5 text-label-lg whitespace-nowrap text-primary hover:bg-surface-container-low disabled:opacity-60 sm:px-4'
            : 'cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-on-primary hover:bg-primary disabled:opacity-60'
        }
      >
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
      {error && (
        <p
          role="alert"
          className={
            compact
              ? 'absolute right-0 mt-2 w-56 rounded-xl border border-outline-variant bg-white p-3 text-body-sm text-error shadow-dashboard'
              : 'mt-2 text-body-sm text-error'
          }
        >
          Sign-out failed. Please retry.
        </p>
      )}
    </div>
  );
}
