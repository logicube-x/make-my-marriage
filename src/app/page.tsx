import type { Metadata } from 'next';
import localFont from 'next/font/local';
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

const manrope = localFont({ src: '../styles/fonts/manrope.woff2', weight: '400 700' });
const display = localFont({
  src: '../styles/fonts/instrument-serif.woff2',
  weight: '400',
  variable: '--instrument-serif',
});
const script = localFont({
  src: '../styles/fonts/great-vibes.woff2',
  weight: '400',
  variable: '--great-vibes',
});
const symbols = localFont({
  src: '../styles/fonts/material-symbols.woff2',
  weight: '300',
  variable: '--material-symbols',
  display: 'block',
  adjustFontFallback: false,
});

function Hero() {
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
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mt-8">
          <a
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-primary-container text-on-primary text-label-lg hover:bg-primary transition-all duration-200 motion-safe:active:scale-95"
            href="#final-cta"
          >
            <span>Start planning</span>
            <span aria-hidden="true" className="symbol text-[18px]">
              arrow_forward
            </span>
          </a>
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

export default function HomePage() {
  return (
    <div
      id="home"
      className={`home ${manrope.className} ${display.variable} ${script.variable} ${symbols.variable} bg-surface text-on-surface text-body-md antialiased selection:bg-secondary-container selection:text-on-secondary-fixed`}
    >
      <HomeHeader />
      <main>
        <Hero />
        <WeddingDemo />
        <SharedWorkspace />
        <PlanningFeatures />
        <FamilyPlanning />
        <HowItWorks />
        <GuestExperience />
        <WeddingMemories />
        <Privacy />
        <FrequentlyAskedQuestions />
        <PlanningCallToAction />
      </main>
      <HomeFooter />
    </div>
  );
}
