'use client';

import { useState } from 'react';
import { notifySessionChange } from '@/modules/auth/components/session-sync';

export function LogoutButton() {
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
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={logout}
        className="cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-on-primary hover:bg-primary disabled:opacity-60"
      >
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-error">
          Sign-out failed. Please retry.
        </p>
      )}
    </div>
  );
}
