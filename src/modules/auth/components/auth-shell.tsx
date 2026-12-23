import Link from 'next/link';
import type { ReactNode } from 'react';
import { LoginBrandPanel, SignupBrandPanel } from '@/modules/auth/components/auth-brand-panel';
import { SessionSync } from '@/modules/auth/components/session-sync';

function GuestNote({ signup }: { signup: boolean }) {
  return (
    <aside
      className={`mt-5 flex items-start gap-3 rounded-xl border border-outline-variant/60 bg-secondary-container/40 p-4 sm:mt-8 sm:border-outline-variant/50 sm:bg-primary-fixed/35 lg:mt-6 lg:bg-secondary-container/40 ${signup ? 'lg:border-secondary-fixed-dim/60' : 'lg:border-secondary-container'}`}
    >
      <span
        aria-hidden="true"
        className="symbol mt-0.5 hidden text-[20px] text-primary-container sm:block lg:hidden"
      >
        info
      </span>
      <span
        aria-hidden="true"
        className="symbol mt-0.5 hidden text-[20px] text-primary-container lg:block"
      >
        mail
      </span>
      <p
        className={`text-body-sm text-on-secondary-fixed-variant max-sm:leading-relaxed sm:text-on-surface-variant ${signup ? 'lg:leading-relaxed' : ''}`}
      >
        <strong
          className={`font-semibold text-on-surface max-sm:text-label-md max-sm:text-primary-container lg:text-label-lg ${signup ? '' : 'lg:mb-0.5 lg:block'}`}
        >
          Here as a guest?
        </strong>{' '}
        Open the private invitation link sent to your email. No account is required.
      </p>
    </aside>
  );
}

export function AuthShell({
  mode,
  children,
}: {
  mode: 'login' | 'signup' | 'account';
  children: ReactNode;
}) {
  const signup = mode === 'signup';
  return (
    <div className="flex min-h-dvh bg-surface text-on-surface antialiased selection:bg-secondary-container selection:text-on-secondary-fixed">
      <SessionSync authForm={mode !== 'account'} />
      {signup ? <SignupBrandPanel /> : <LoginBrandPanel />}
      <div
        className={`mx-auto flex w-full max-w-[390px] flex-col px-6 py-6 sm:max-w-3xl lg:w-1/2 lg:max-w-none ${signup ? 'lg:justify-between lg:p-14 xl:p-16' : 'lg:px-10 lg:py-8 xl:px-14 lg:[@media(max-height:784px)]:py-3'}`}
      >
        <header className="mb-8 flex items-center justify-between sm:mb-0 sm:max-lg:pb-6 lg:justify-end">
          <Link
            href="/"
            className="font-display text-headline-md tracking-tight text-primary-container max-[360px]:text-[23px] lg:hidden"
          >
            Make My Marriage
          </Link>
          <Link
            href="/"
            className={`inline-flex items-center gap-1.5 text-label-md text-on-surface-variant hover:text-primary max-sm:min-h-11 max-sm:gap-1 max-sm:px-1 ${signup ? 'sm:text-label-lg sm:tracking-normal' : 'sm:max-lg:text-label-lg sm:max-lg:tracking-normal'}`}
          >
            <span aria-hidden="true" className="sm:max-lg:hidden">
              ←
            </span>
            <span aria-hidden="true" className="symbol hidden text-[18px] sm:max-lg:block">
              arrow_back
            </span>
            Back to home
          </Link>
        </header>
        <main
          className={`mx-auto w-full sm:max-w-[420px] sm:max-lg:my-auto sm:max-lg:py-8 ${signup ? 'lg:my-8' : 'lg:my-auto lg:max-w-[400px] lg:py-4 lg:[@media(max-height:784px)]:py-2'}`}
        >
          {children}
          {mode !== 'account' && <GuestNote signup={signup} />}
        </main>
        <footer
          className={`mt-auto flex flex-col items-center gap-1.5 pt-8 pb-2 text-label-md text-on-surface-variant sm:mt-0 sm:flex-row sm:justify-between sm:pt-6 sm:pb-0 sm:max-lg:text-body-sm sm:max-lg:tracking-normal lg:pt-4 ${signup ? 'lg:gap-3 lg:text-body-sm lg:tracking-normal lg:max-xl:flex-wrap' : 'lg:[@media(max-height:784px)]:pt-2'}`}
        >
          <div className="flex flex-wrap items-center justify-center gap-2 max-sm:min-h-11 min-[360px]:max-sm:gap-3">
            <span>Privacy Policy</span> · <span>Terms of Service</span> ·
            <Link
              href="/#faqs"
              className="inline-flex items-center hover:underline max-sm:min-h-11"
            >
              Get help
            </Link>
          </div>
          <p className="max-sm:text-body-sm max-sm:tracking-normal max-sm:text-outline">
            © 2026 Make My Marriage
          </p>
        </footer>
      </div>
    </div>
  );
}
