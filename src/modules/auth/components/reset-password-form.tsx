'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { notifySessionChange } from '@/modules/auth/components/session-sync';

const inputStyle =
  'h-13 w-full rounded-xl border border-outline-variant bg-surface-container-lowest text-body-lg placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none aria-invalid:border-error aria-invalid:ring-error sm:text-body-md';

const minPasswordLength = 8;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

type FormState =
  | 'checking'
  | 'invalid-link'
  | 'idle'
  | 'submitting'
  | 'success'
  | 'network'
  | 'rate-limited'
  | 'unavailable';

function readHashToken() {
  const raw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const params = new URLSearchParams(raw);
  const candidate = params.get('token');
  return candidate && tokenPattern.test(candidate) ? candidate : null;
}

export function ResetPasswordForm() {
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const extractedTokenRef = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [state, setState] = useState<FormState>('checking');

  useEffect(() => {
    function syncTokenFromHash() {
      const fromHash = readHashToken();
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      if (fromHash) {
        extractedTokenRef.current = fromHash;
        setToken(fromHash);
        setState('idle');
      } else if (extractedTokenRef.current) {
        setToken(extractedTokenRef.current);
        setState('idle');
      } else {
        setToken(null);
        setState('invalid-link');
      }
    }

    syncTokenFromHash();
    window.addEventListener('hashchange', syncTokenFromHash);
    return () => window.removeEventListener('hashchange', syncTokenFromHash);
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || state === 'submitting' || !passwordRef.current || !confirmRef.current) return;

    const password = passwordRef.current.value;
    const confirm = confirmRef.current.value;
    if (password.length < minPasswordLength) {
      setPasswordError(`Password must be at least ${minPasswordLength} characters.`);
      passwordRef.current.focus();
      return;
    }
    if (password.length > 256) {
      setPasswordError('Password must be 256 characters or fewer.');
      passwordRef.current.focus();
      return;
    }
    if (confirm !== password) {
      setConfirmError('Passwords do not match.');
      confirmRef.current.focus();
      return;
    }

    setPasswordError('');
    setConfirmError('');
    setState('submitting');

    try {
      const response = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      if (response.status === 200) {
        notifySessionChange();
        extractedTokenRef.current = null;
        setToken(null);
        setState('success');
        return;
      }
      if (response.status === 400) {
        const result = (await response.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        if (result?.error?.code === 'INVALID_RESET_TOKEN') {
          extractedTokenRef.current = null;
          setToken(null);
          setState('invalid-link');
          return;
        }
        setPasswordError('Please check your new password and try again.');
        setState('idle');
        return;
      }
      if (response.status === 429) {
        setState('rate-limited');
        return;
      }
      setState('unavailable');
    } catch {
      setState('network');
    }
  }

  if (state === 'checking') {
    return (
      <div className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-6 text-body-md text-on-surface-variant">
        Checking reset link...
      </div>
    );
  }

  if (state === 'success') {
    return (
      <div className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-6 shadow-ambient">
        <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-secondary-container/60 text-primary-container">
          <span aria-hidden="true" className="symbol text-[24px]">
            check_circle
          </span>
        </div>
        <h2 className="font-display text-headline-md text-on-surface">Password updated</h2>
        <p className="mt-2 text-body-md text-on-surface-variant">
          Your password has been changed and earlier sessions have been signed out.
        </p>
        <Link
          href="/login"
          className="mt-6 flex h-13 w-full items-center justify-center rounded-xl bg-primary-container text-label-lg text-on-primary hover:bg-primary motion-safe:transition-colors"
        >
          Sign in with new password
        </Link>
      </div>
    );
  }

  if (state === 'invalid-link') {
    return (
      <div className="rounded-2xl border border-tertiary-fixed-dim bg-tertiary-fixed/35 p-6">
        <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant">
          <span aria-hidden="true" className="symbol text-[24px]">
            link_off
          </span>
        </div>
        <h2 className="font-display text-headline-md text-on-surface">
          This reset link has expired
        </h2>
        <p className="mt-2 text-body-md text-on-tertiary-fixed-variant">
          Reset links are single-use and valid for 15 minutes. Request a new link to update your
          password.
        </p>
        <Link
          href="/forgot-password"
          className="mt-6 flex h-13 w-full items-center justify-center rounded-xl bg-primary-container text-label-lg text-on-primary hover:bg-primary motion-safe:transition-colors"
        >
          Request a new link
        </Link>
        <Link
          href="/login"
          className="mt-3 block w-full py-2 text-center text-label-md text-primary-container hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  const busy = state === 'submitting';

  return (
    <form noValidate onSubmit={onSubmit}>
      {(state === 'network' || state === 'unavailable' || state === 'rate-limited') && (
        <div
          role="alert"
          className={`mb-4 flex gap-2.5 rounded-xl border p-3.5 text-body-sm ${
            state === 'rate-limited'
              ? 'border-tertiary-fixed-dim bg-tertiary-fixed/45 text-on-tertiary-fixed-variant'
              : 'border-error/25 bg-error-container/50 text-on-error-container'
          }`}
        >
          <span aria-hidden="true" className="symbol mt-0.5 text-[18px]">
            {state === 'rate-limited' ? 'hourglass_top' : 'error'}
          </span>
          <div>
            <p className="text-label-lg">
              {state === 'rate-limited'
                ? 'Rate limit reached'
                : state === 'network'
                  ? 'Connection interrupted'
                  : 'Service unavailable'}
            </p>
            <p>
              {state === 'rate-limited'
                ? 'Too many attempts. Please wait a few minutes before trying again.'
                : state === 'network'
                  ? 'Check your connection and try again.'
                  : 'Could not update your password right now. Please try again shortly.'}
            </p>
          </div>
        </div>
      )}

      <div className="mb-4 sm:mb-5">
        <label className="mb-1.5 block text-label-lg sm:max-lg:mb-2" htmlFor="new-password">
          New password
        </label>
        <div className="relative flex items-center">
          <input
            id="new-password"
            ref={passwordRef}
            type={showPassword ? 'text' : 'password'}
            required
            disabled={busy}
            autoComplete="new-password"
            placeholder="Enter a new password"
            minLength={minPasswordLength}
            maxLength={256}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? 'new-password-error' : 'new-password-hint'}
            onChange={() => {
              setPasswordError('');
              if (state !== 'idle') setState('idle');
            }}
            className={`${inputStyle} pr-12 pl-4`}
          />
          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            disabled={busy}
            onClick={() => setShowPassword((value) => !value)}
            className="absolute right-0.5 grid size-11 cursor-pointer place-items-center rounded-lg text-on-surface-variant hover:text-on-surface max-sm:right-1 max-sm:text-outline"
          >
            <span aria-hidden="true" className="symbol text-[20px]">
              {showPassword ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        </div>
        {passwordError ? (
          <p
            id="new-password-error"
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 text-body-sm text-error"
          >
            <span aria-hidden="true" className="symbol text-[16px]">
              error
            </span>
            {passwordError}
          </p>
        ) : (
          <p id="new-password-hint" className="mt-1.5 text-body-sm text-on-surface-variant">
            At least {minPasswordLength} characters
          </p>
        )}
      </div>

      <div>
        <label className="mb-1.5 block text-label-lg sm:max-lg:mb-2" htmlFor="confirm-password">
          Confirm new password
        </label>
        <div className="relative flex items-center">
          <input
            id="confirm-password"
            ref={confirmRef}
            type={showConfirm ? 'text' : 'password'}
            required
            disabled={busy}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            maxLength={256}
            aria-invalid={Boolean(confirmError)}
            aria-describedby={confirmError ? 'confirm-password-error' : undefined}
            onChange={() => {
              setConfirmError('');
              if (state !== 'idle') setState('idle');
            }}
            className={`${inputStyle} pr-12 pl-4`}
          />
          <button
            type="button"
            aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}
            disabled={busy}
            onClick={() => setShowConfirm((value) => !value)}
            className="absolute right-0.5 grid size-11 cursor-pointer place-items-center rounded-lg text-on-surface-variant hover:text-on-surface max-sm:right-1 max-sm:text-outline"
          >
            <span aria-hidden="true" className="symbol text-[20px]">
              {showConfirm ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        </div>
        {confirmError && (
          <p
            id="confirm-password-error"
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 text-body-sm text-error"
          >
            <span aria-hidden="true" className="symbol text-[16px]">
              error
            </span>
            {confirmError}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={busy}
        className="mt-6 flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-container text-label-lg text-on-primary enabled:hover:bg-primary disabled:cursor-wait disabled:opacity-70 motion-safe:transition-colors"
      >
        {busy && (
          <span
            aria-hidden="true"
            className="size-4 rounded-full border-2 border-white/40 border-t-white motion-safe:animate-spin"
          />
        )}
        {busy ? 'Updating password...' : 'Update password'}
      </button>
    </form>
  );
}
