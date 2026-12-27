'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { AuthAlert, type AuthAlertState } from '@/modules/auth/components/auth-alert';
import { notifySessionChange } from '@/modules/auth/components/session-sync';
import { VerifyEmail } from '@/modules/auth/components/verify-email';

type SharedState = 'idle' | 'loading' | 'network' | 'rate-limited';

type AuthFormProps =
  | { mode: 'login'; initialState: SharedState | AuthAlertState }
  | { mode: 'signup'; initialState: SharedState };

const signupPasswordLength = 8;
const inputStyle =
  'h-13 w-full rounded-xl border border-outline-variant bg-surface-container-lowest text-body-lg placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none aria-invalid:border-error aria-invalid:ring-error sm:text-body-md';

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-center gap-1.5 text-body-sm text-error">
      <span aria-hidden="true" className="symbol text-[16px]">
        error
      </span>
      {message}
    </p>
  );
}

export function AuthForm({ mode, initialState }: AuthFormProps) {
  const router = useRouter();
  const signup = mode === 'signup';
  const submitLabel = signup ? 'Create account' : 'Sign in';
  const loadingLabel = signup ? 'Creating account...' : 'Signing in...';
  const fullName = useRef<HTMLInputElement>(null);
  const [missingName, setMissingName] = useState(false);
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [invalidEmail, setInvalidEmail] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [state, setState] = useState(initialState);
  const [notice, setNotice] = useState('');
  const [verification, setVerification] = useState<{ localFile: string | null } | null>(null);
  const dividerStyle = signup
    ? 'border-outline-variant/70'
    : 'border-outline-variant sm:border-outline-variant/60';
  const busy = state === 'loading';

  function resetFeedback() {
    setState('idle');
    setNotice('');
  }

  function explainPreview(feature: string) {
    setState('idle');
    setNotice(`${feature} isn’t available yet. No information was sent.`);
  }

  async function submitCredentials() {
    if (busy || !email.current || !password.current) return;
    setState('loading');
    setNotice('');
    const payload = {
      email: email.current.value.trim(),
      password: password.current.value,
      ...(signup ? { fullName: fullName.current?.value.trim() } : {}),
    };
    try {
      const response = await fetch(signup ? '/api/v1/auth/register' : '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (response.status === 200 && result.data?.authenticated) {
        notifySessionChange();
        window.location.replace('/account');
        return;
      }
      setState('idle');
      if (signup && response.status === 202) {
        setShowPassword(false);
        setVerification({
          localFile:
            result.data.delivery === 'local' ? '.auth-mail/' + result.requestId + '.txt' : null,
        });
        if (verification) setNotice('Use the latest code if this address is available.');
      } else if (result.error?.code === 'ACCOUNT_EXISTS') {
        setNotice('This email already has an account. Sign in with your original password.');
      } else if (response.status === 401) setState('invalid-credentials');
      else if (result.error?.code === 'EMAIL_UNVERIFIED') setState('unverified');
      else if (response.status === 429)
        setNotice(
          'Too many attempts. Try again in ' +
            Math.ceil(Number(response.headers.get('Retry-After')) / 60) +
            ' minutes.',
        );
      else
        setNotice(
          response.status === 400
            ? 'Check your details and enter a valid email address.'
            : 'The service is unavailable. Please try again.',
        );
    } catch {
      setState('idle');
      setNotice('Connection interrupted. Please try again.');
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !email.current || !password.current) return;
    resetFeedback();
    const nameMissing = signup && !fullName.current?.value.trim();
    const emailInvalid =
      !email.current.validity.valid || !email.current.value.split('@')[1]?.includes('.');
    let passwordMessage = '';
    if (password.current.validity.valueMissing) {
      passwordMessage = signup ? 'Please create a password.' : 'Please enter your password.';
    } else if (signup && password.current.value.length < signupPasswordLength) {
      passwordMessage = `Use at least ${signupPasswordLength} characters.`;
    }
    setMissingName(nameMissing);
    setInvalidEmail(emailInvalid);
    setPasswordError(passwordMessage);
    if (nameMissing) fullName.current?.focus();
    else if (emailInvalid) email.current.focus();
    else if (passwordMessage) password.current.focus();
    else void submitCredentials();
  }

  return (
    <>
      {verification && (
        <VerifyEmail
          localFile={verification.localFile}
          onEdit={() => {
            setVerification(null);
            resetFeedback();
          }}
          onResend={submitCredentials}
          notice={notice}
          sending={busy}
        />
      )}
      <form hidden={!!verification} noValidate onSubmit={handleSubmit} aria-busy={busy}>
        <a
          href="/api/v1/auth/google"
          aria-disabled={busy || undefined}
          onClick={(event) => {
            if (busy) {
              event.preventDefault();
              return;
            }
            setState('loading');
            setNotice('');
          }}
          className={`flex h-13 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-label-lg hover:bg-surface-container-low sm:max-lg:shadow-xs motion-safe:transition-colors motion-safe:active:scale-[0.99] ${
            busy ? 'pointer-events-none opacity-60' : ''
          }`}
        >
          <svg
            aria-hidden="true"
            className={signup ? 'size-5' : 'size-5 lg:scale-90'}
            viewBox="0 0 24 24"
          >
            <path
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              fill="#4285F4"
            ></path>
            <path
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              fill="#34A853"
            ></path>
            <path
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              fill="#FBBC05"
            ></path>
            <path
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              fill="#EA4335"
            ></path>
          </svg>
          Continue with Google
        </a>
        <div className="my-6 flex items-center gap-3 text-body-sm text-on-surface-variant max-sm:text-outline sm:max-lg:text-label-md">
          <span className={`grow border-t ${dividerStyle}`} />
          {signup ? 'or sign up with email' : 'or sign in with email'}
          <span className={`grow border-t ${dividerStyle}`} />
        </div>

        {state !== 'idle' && state !== 'loading' && (
          <AuthAlert
            state={state}
            onAction={() => {
              if (state === 'unverified') router.push('/signup');
              else {
                resetFeedback();
                (fullName.current ?? email.current)?.focus();
              }
            }}
          />
        )}

        {signup && (
          <div className="mb-4">
            <label className="mb-1.5 block text-label-lg sm:max-lg:mb-2" htmlFor="full-name">
              Full name
            </label>
            <div className="relative flex items-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="pointer-events-none absolute left-3.5 size-5 text-outline"
              >
                <circle cx="12" cy="8" r="3.25" />
                <path d="M4.75 19.25v-1.6c0-2.4 4.85-3.65 7.25-3.65s7.25 1.25 7.25 3.65v1.6z" />
              </svg>
              <input
                id="full-name"
                ref={fullName}
                type="text"
                required
                autoComplete="name"
                maxLength={100}
                placeholder="Riya Sharma"
                disabled={busy}
                aria-invalid={missingName}
                aria-describedby={missingName ? 'name-error' : undefined}
                onChange={() => {
                  setMissingName(false);
                  resetFeedback();
                }}
                className={`${inputStyle} pr-4 pl-11`}
              />
            </div>
            {missingName && <FieldError id="name-error" message="Please enter your full name." />}
          </div>
        )}

        <div className={signup ? 'mb-4' : 'mb-4 sm:mb-5'}>
          <label className="mb-1.5 block text-label-lg sm:max-lg:mb-2" htmlFor="email">
            Email address
          </label>
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className={`symbol pointer-events-none absolute left-3.5 text-[20px] ${signup ? 'text-outline' : 'text-on-surface-variant max-sm:text-outline'}`}
            >
              mail
            </span>
            <input
              id="email"
              ref={email}
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              placeholder="you@example.com"
              disabled={busy}
              aria-invalid={invalidEmail}
              aria-describedby={invalidEmail ? 'email-error' : undefined}
              onChange={() => {
                setInvalidEmail(false);
                resetFeedback();
              }}
              className={`${inputStyle} pr-4 pl-11`}
            />
          </div>
          {invalidEmail && (
            <FieldError id="email-error" message="Please enter a valid email address." />
          )}
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between sm:max-lg:mb-2">
            <label htmlFor="password" className="text-label-lg">
              Password
            </label>
            {!signup && (
              <button
                type="button"
                disabled={busy}
                onClick={() => explainPreview('Password recovery')}
                className="cursor-pointer text-label-md text-primary-container hover:underline max-sm:-my-2 max-sm:min-h-11 max-sm:text-secondary"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative flex items-center">
            <input
              id="password"
              ref={password}
              type={showPassword ? 'text' : 'password'}
              required
              disabled={busy}
              autoComplete={signup ? 'new-password' : 'current-password'}
              placeholder={signup ? 'Create a password' : 'Enter your password'}
              maxLength={256}
              minLength={signup ? signupPasswordLength : undefined}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={
                passwordError ? 'password-error' : signup ? 'password-hint' : undefined
              }
              onChange={() => {
                setPasswordError('');
                resetFeedback();
              }}
              className={`${inputStyle} pr-12 pl-4`}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              disabled={busy}
              onClick={() => setShowPassword((value) => !value)}
              className={`absolute right-0.5 max-sm:right-1 grid size-11 cursor-pointer place-items-center rounded-lg hover:text-on-surface ${signup ? 'text-outline' : 'text-on-surface-variant max-sm:text-outline'}`}
            >
              <span aria-hidden="true" className="symbol text-[20px]">
                {showPassword ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          </div>
          {passwordError ? (
            <FieldError id="password-error" message={passwordError} />
          ) : (
            signup && (
              <p id="password-hint" className="mt-1.5 text-body-sm text-on-surface-variant">
                At least {signupPasswordLength} characters
              </p>
            )
          )}
        </div>

        <button
          type="submit"
          disabled={busy}
          className={`flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-container text-label-lg text-on-primary enabled:hover:bg-primary disabled:cursor-wait disabled:opacity-70 motion-safe:transition-colors motion-safe:enabled:active:scale-[0.99] ${signup ? 'mt-4' : 'mt-6 lg:mt-5'}`}
        >
          {busy && (
            <span
              aria-hidden="true"
              className="size-4 rounded-full border-2 border-white/40 border-t-white motion-safe:animate-spin"
            />
          )}
          {busy ? loadingLabel : submitLabel}
        </button>
        <p
          role="status"
          className="mt-4 rounded-xl bg-surface-container p-3 text-body-sm text-on-surface-variant empty:hidden"
        >
          {notice}
        </p>
        <p className="mt-6 text-center text-body-md text-on-surface-variant">
          {signup ? 'Already have an account?' : "Don't have an account?"}{' '}
          <Link
            href={signup ? '/login' : '/signup'}
            className="inline-flex items-center text-label-lg text-primary-container hover:underline max-sm:min-h-11 max-sm:px-1 sm:ml-1"
          >
            {signup ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </form>
    </>
  );
}
