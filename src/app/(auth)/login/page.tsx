import { redirect } from 'next/navigation';
import { currentAccount } from '@/server/auth/session';
import type { Metadata } from 'next';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { AuthForm } from '@/modules/auth/components/auth-form';

export const metadata: Metadata = {
  title: 'Sign in — Make My Marriage',
};

const previewStates = [
  'invalid-credentials',
  'unverified',
  'loading',
  'network',
  'rate-limited',
] as const;

const googleMessages: Record<string, string> = {
  unavailable: 'Google sign-in is not configured yet. Use email sign-in or try again later.',
  cancelled: 'Google sign-in was cancelled. You can try again anytime.',
  conflict:
    'This email is already linked to a different Google account. Sign in with your original method.',
  error: 'Could not complete Google sign-in. Please try again.',
};

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  if (await currentAccount()) redirect('/account');
  const params = await searchParams;
  const state = process.env.NODE_ENV === 'development' ? params.state : undefined;
  const preview = previewStates.find((value) => value === state) ?? 'idle';
  const googleKey = typeof params.google === 'string' ? params.google : '';
  const googleNotice = googleMessages[googleKey];
  return (
    <AuthShell mode="login">
      <h1 className="font-display text-display-lg-mobile sm:text-headline-lg">Welcome back</h1>
      <p className="mt-2 mb-7 text-body-lg text-on-surface-variant sm:max-lg:mb-8">
        Sign in to continue planning your wedding.
      </p>
      {params.verified === '1' && (
        <p
          role="status"
          className="mb-5 rounded-xl bg-secondary-container/40 p-4 text-body-md text-primary"
        >
          Email verified. Sign in to continue.
        </p>
      )}
      {googleNotice && (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-error/25 bg-error-container/50 p-4 text-body-sm text-on-error-container"
        >
          {googleNotice}
        </p>
      )}
      <AuthForm key={preview} mode="login" initialState={preview} />
    </AuthShell>
  );
}
