'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';

const inputStyle =
  'h-13 w-full rounded-xl border border-outline-variant bg-surface-container-lowest text-body-lg placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none aria-invalid:border-error aria-invalid:ring-error sm:text-body-md';

type FormState = 'idle' | 'loading' | 'sent' | 'network' | 'rate-limited' | 'unavailable';

export function ForgotPasswordForm() {
  const emailRef = useRef<HTMLInputElement>(null);
  const [invalidEmail, setInvalidEmail] = useState(false);
  const [state, setState] = useState<FormState>('idle');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const busy = state === 'loading';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !emailRef.current) return;
    const value = emailRef.current.value.trim();
    if (value.length > 254 || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(value)) {
      setInvalidEmail(true);
      emailRef.current.focus();
      return;
    }
    setInvalidEmail(false);
    setState('loading');
    try {
      const response = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value }),
      });
      if (response.status === 202) {
        setSubmittedEmail(value);
        setState('sent');
        return;
      }
      if (response.status === 429) {
        setState('rate-limited');
        return;
      }
      if (response.status === 400) {
        setInvalidEmail(true);
        setState('idle');
        emailRef.current.focus();
        return;
      }
      setState('unavailable');
    } catch {
      setState('network');
    }
  }

  if (state === 'sent') {
    return (
      <div className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-6 shadow-ambient">
        <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-secondary-container/60 text-primary-container">
          <span aria-hidden="true" className="symbol text-[24px]">
            mark_email_read
          </span>
        </div>
        <h2 className="font-display text-headline-md text-on-surface">Check your email</h2>
        <p className="mt-2 text-body-md text-on-surface-variant">
          If an account exists for{' '}
          <strong className="font-semibold text-on-surface">{submittedEmail}</strong>, we’ve sent a
          password reset link. It expires in 15 minutes and can only be used once.
        </p>
        <Link
          href="/login"
          className="mt-6 flex h-13 w-full items-center justify-center rounded-xl bg-primary-container text-label-lg text-on-primary hover:bg-primary motion-safe:transition-colors"
        >
          Back to sign in
        </Link>
        <button
          type="button"
          onClick={() => setState('idle')}
          className="mt-3 w-full cursor-pointer py-2 text-center text-label-md text-primary-container hover:underline"
        >
          Didn’t get it? Try again
        </button>
      </div>
    );
  }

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
                  : 'Could not send a reset email right now. Please try again shortly.'}
            </p>
          </div>
        </div>
      )}

      <div>
        <label className="mb-1.5 block text-label-lg sm:max-lg:mb-2" htmlFor="reset-email">
          Email address
        </label>
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className="symbol pointer-events-none absolute left-3.5 text-[20px] text-on-surface-variant max-sm:text-outline"
          >
            mail
          </span>
          <input
            id="reset-email"
            ref={emailRef}
            type="email"
            required
            autoComplete="email"
            maxLength={254}
            placeholder="you@example.com"
            defaultValue={submittedEmail}
            disabled={busy}
            aria-invalid={invalidEmail}
            aria-describedby={invalidEmail ? 'reset-email-error' : undefined}
            onChange={() => {
              setInvalidEmail(false);
              if (state !== 'idle') setState('idle');
            }}
            className={`${inputStyle} pr-4 pl-11`}
          />
        </div>
        {invalidEmail && (
          <p
            id="reset-email-error"
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 text-body-sm text-error"
          >
            <span aria-hidden="true" className="symbol text-[16px]">
              error
            </span>
            Please enter a valid email address.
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
        {busy ? 'Sending link...' : 'Send reset link'}
      </button>

      <p className="mt-6 text-center text-body-md text-on-surface-variant">
        Remembered your password?{' '}
        <Link href="/login" className="text-label-lg text-primary-container hover:underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
