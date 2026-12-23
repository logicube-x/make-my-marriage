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

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  if (await currentAccount()) redirect('/account');
  const params = await searchParams;
  const state = process.env.NODE_ENV === 'development' ? params.state : undefined;
  const preview = previewStates.find((value) => value === state) ?? 'idle';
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
      <AuthForm key={preview} mode="login" initialState={preview} />
    </AuthShell>
  );
}
