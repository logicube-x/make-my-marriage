import { redirect } from 'next/navigation';
import { currentAccount } from '@/server/auth/session';
import type { Metadata } from 'next';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { AuthForm } from '@/modules/auth/components/auth-form';

export const metadata: Metadata = {
  title: 'Create your account — Make My Marriage',
};

const previewStates = ['loading', 'network', 'rate-limited'] as const;

export default async function SignupPage({ searchParams }: PageProps<'/signup'>) {
  if (await currentAccount()) redirect('/account');
  const params = await searchParams;
  const state = process.env.NODE_ENV === 'development' ? params.state : undefined;
  const preview = previewStates.find((value) => value === state) ?? 'idle';
  return (
    <AuthShell mode="signup">
      <h1 className="font-display text-display-lg-mobile sm:text-headline-lg">
        Create your account
      </h1>
      <p className="mt-2 mb-7 text-body-lg text-on-surface-variant sm:max-lg:mb-8">
        Start planning your wedding in one shared workspace.
      </p>
      <AuthForm key={preview} mode="signup" initialState={preview} />
    </AuthShell>
  );
}
