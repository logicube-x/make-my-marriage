'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

type Props = {
  localFile: string | null;
  onResend: () => Promise<void>;
  onEdit: () => void;
  sending: boolean;
  notice: string;
};

export function VerifyEmail({ localFile, onResend, onEdit, sending, notice }: Props) {
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const busy = checking || sending;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const token = new FormData(event.currentTarget).get('code');
    setChecking(true);
    setMessage('');
    try {
      const response = await fetch('/api/v1/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (response.status === 204) {
        window.location.replace('/login?verified=1');
        return;
      }
      if (response.status === 400)
        setMessage('This code is incorrect or expired. Check the latest code or request another.');
      else if (response.status === 429)
        setMessage('Too many attempts. Please wait before trying again.');
      else setMessage('Could not verify your email. Please try again.');
    } catch {
      setMessage('Connection interrupted. Please try again.');
    }
    setChecking(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-body-md text-on-surface-variant">
      <h2 tabIndex={-1} className="text-headline-sm text-on-surface">
        Verify your email
      </h2>
      <p>
        For a new account, enter the latest eight-digit code within 15 minutes in this browser. If
        you already have an account, sign in instead.
      </p>
      {localFile ? (
        <p className="rounded-xl bg-secondary-container/40 p-4 text-body-sm">
          In local development, new accounts receive a code in a private file. Open{' '}
          <code className="break-all">{localFile}</code> in the project folder.
        </p>
      ) : (
        <p>Check your inbox and spam folder for the latest code.</p>
      )}
      <label className="block text-label-lg text-on-surface">
        Verification code
        <input
          type="text"
          name="code"
          inputMode="numeric"
          pattern="[0-9]{8}"
          minLength={8}
          maxLength={8}
          required
          autoComplete="one-time-code"
          disabled={busy}
          className="mt-2 h-13 w-full rounded-xl border border-outline-variant bg-white px-4 text-base tracking-widest focus:outline-primary-container"
        />
      </label>
      {(message || notice) && (
        <p role="alert" className="text-error">
          {message || notice}
        </p>
      )}
      <button
        disabled={busy}
        type="submit"
        className="h-13 w-full cursor-pointer rounded-xl bg-primary-container text-label-lg text-white hover:bg-primary disabled:opacity-60"
      >
        {checking ? 'Verifying…' : 'Verify email'}
      </button>
      <div className="flex justify-between text-label-lg text-primary-container">
        <button
          type="button"
          disabled={busy}
          className="cursor-pointer hover:underline"
          onClick={onEdit}
        >
          Edit details
        </button>
        <button
          type="button"
          disabled={busy}
          className="cursor-pointer hover:underline"
          onClick={() => {
            setMessage('');
            void onResend();
          }}
        >
          {sending ? 'Sending…' : 'Resend code'}
        </button>
      </div>
      <p className="text-center">
        Already registered?{' '}
        <Link href="/login" className="text-label-lg text-primary-container hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
