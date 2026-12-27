import type { Metadata } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { currentAccount } from '@/server/auth/session';
import { FamilyPlanning, HowItWorks } from '@/modules/home/components/family-planning';
import { FrequentlyAskedQuestions } from '@/modules/home/components/frequently-asked-questions';
import {
  GuestExperience,
  Privacy,
  WeddingMemories,
} from '@/modules/home/components/guest-experience';
import { HomeFooter, PlanningCallToAction } from '@/modules/home/components/home-footer';
import { HomeHeader } from '@/modules/home/components/home-header';
import { PlanningFeatures, SharedWorkspace } from '@/modules/home/components/planning-features';
import { WeddingDemo } from '@/modules/home/components/wedding-demo';

export const metadata: Metadata = {
  title: 'Make My Marriage — Every function. Both families. One plan.',
  description: 'From checklists to photos, plan your entire wedding in one shared space.',
};

const script = localFont({
  src: '../styles/fonts/great-vibes.woff2',
  weight: '400',
  variable: '--great-vibes',
});

function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="relative isolate overflow-hidden pt-12 pb-10 md:pt-16 md:pb-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-40 left-1/2 -z-10 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-secondary-container/40 blur-3xl"
      />
      <div className="mx-auto max-w-[1200px] px-6 text-center">
        <p className="text-label-sm uppercase tracking-widest text-secondary mb-4">
          DESIGNED FOR INDIAN WEDDINGS
        </p>
        <h1 className="font-display text-display-lg-mobile md:text-[78px] md:leading-[82px] md:tracking-[-0.02em] text-on-surface max-w-4xl mx-auto">
          Plan your entire wedding <br />
          <span className="font-script text-[1.15em] leading-none text-primary-container">
            together
          </span>
        </h1>
        <p className="text-body-lg text-on-surface-variant max-w-[620px] mx-auto mt-5">
          From checklists to photos, plan your entire wedding in one shared space.
        </p>
        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5 mt-8">
          <Link
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-primary-container text-on-primary text-label-lg hover:bg-primary transition-all duration-200 motion-safe:active:scale-95"
            href={signedIn ? '/onboarding' : '/signup'}
          >
            <span>{signedIn ? 'Go to dashboard' : 'Start planning'}</span>
            <span aria-hidden="true" className="symbol text-[18px]">
              arrow_forward
            </span>
          </Link>
          {!signedIn && (
            <a
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-label-lg hover:bg-surface-container-low transition-all duration-200 motion-safe:active:scale-95"
              href="/api/v1/auth/google"
            >
              <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24">
                <path
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  fill="#4285F4"
                />
                <path
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  fill="#34A853"
                />
                <path
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  fill="#EA4335"
                />
              </svg>
              <span>Continue with Google</span>
            </a>
          )}
          <a
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-label-lg hover:bg-surface-container-low transition-all duration-200 motion-safe:active:scale-95"
            href="#dashboard-preview"
          >
            <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
              play_circle
            </span>
            <span>Explore demo</span>
          </a>
        </div>
        <p className="text-body-sm text-outline mt-4">
          Start planning even before your wedding date is finalised.
        </p>
      </div>
    </section>
  );
}

export default async function HomePage() {
  const account = await currentAccount();
  return (
    <div
      id="home"
      className={`home ${script.variable} bg-surface text-on-surface text-body-md antialiased selection:bg-secondary-container selection:text-on-secondary-fixed`}
    >
      <SessionSync />
      <HomeHeader signedIn={!!account} />
      <main>
        <Hero signedIn={!!account} />
        <WeddingDemo />
        <SharedWorkspace />
        <PlanningFeatures />
        <FamilyPlanning signedIn={!!account} />
        <HowItWorks />
        <GuestExperience />
        <WeddingMemories />
        <Privacy />
        <FrequentlyAskedQuestions />
        <PlanningCallToAction signedIn={!!account} />
      </main>
      <HomeFooter signedIn={!!account} />
    </div>
  );
}
