import Link from 'next/link';

export function PlanningCallToAction({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <section className="py-24 bg-primary-container text-on-primary text-center" id="final-cta">
      <div className="max-w-[720px] mx-auto px-6 space-y-5">
        <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-primary">
          Let&apos;s make wedding planning simpler.
        </h2>
        <p className="text-body-lg text-primary-fixed/85">
          Bring both families together and start organising today.
        </p>
        <div className="pt-3">
          <Link
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-surface text-primary-container text-label-lg hover:bg-surface-container-low transition-all duration-200 motion-safe:active:scale-95"
            href={signedIn ? '/account' : '/signup'}
          >
            <span>{signedIn ? 'Open your account' : 'Start planning your wedding'}</span>
            <span aria-hidden="true" className="symbol text-[18px]">
              arrow_forward
            </span>
          </Link>
        </div>
        <p className="text-body-sm text-primary-fixed-dim">
          Your first step can be as simple as creating your wedding.
        </p>
      </div>
    </section>
  );
}

export function HomeFooter({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className="bg-surface-container-low text-on-surface-variant">
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-outline-variant/50">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-3">
              <svg
                aria-hidden="true"
                className="w-6 h-6 text-primary"
                fill="none"
                viewBox="0 0 32 32"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="12" cy="16" r="7.5" stroke="currentColor" strokeWidth="1.75"></circle>
                <circle cx="20" cy="16" r="7.5" stroke="currentColor" strokeWidth="1.75"></circle>
              </svg>
              <span className="font-display text-headline-md text-primary">Make My Marriage</span>
            </div>
            <p className="text-body-sm text-on-surface-variant max-w-xs">
              One shared space to plan, organise and celebrate your wedding.
            </p>
          </div>
          <div className="md:col-span-2 space-y-2.5">
            <p className="text-label-sm uppercase tracking-wider text-on-surface">Product</p>
            <ul className="space-y-2 text-body-sm">
              <li>
                <a className="hover:text-primary transition-colors" href="#features">
                  Features
                </a>
              </li>
              <li>
                <a className="hover:text-primary transition-colors" href="#how-it-works">
                  How it works
                </a>
              </li>
              <li>
                <a className="hover:text-primary transition-colors" href="#dashboard-preview">
                  Explore demo
                </a>
              </li>
              <li>
                <Link
                  className="hover:text-primary transition-colors"
                  href={signedIn ? '/account' : '/login'}
                >
                  {signedIn ? 'My account' : 'Sign in'}
                </Link>
              </li>
              {!signedIn && (
                <li>
                  <Link className="hover:text-primary transition-colors" href="/signup">
                    Start planning
                  </Link>
                </li>
              )}
            </ul>
          </div>
          <div className="md:col-span-2 space-y-2.5">
            <p className="text-label-sm uppercase tracking-wider text-on-surface">Resources</p>
            <ul className="space-y-2 text-body-sm">
              <li>
                <a className="hover:text-primary transition-colors" href="#faqs">
                  FAQs
                </a>
              </li>
              <li>
                <a className="hover:text-primary transition-colors" href="#faqs">
                  Help centre
                </a>
              </li>
              <li>
                <a className="hover:text-primary transition-colors" href="#final-cta">
                  Contact us
                </a>
              </li>
            </ul>
          </div>
          <div className="md:col-span-3 space-y-2.5">
            <p className="text-label-sm uppercase tracking-wider text-on-surface">Legal</p>
            <ul className="space-y-2 text-body-sm">
              <li>Privacy Policy</li>
              <li>Terms of Service</li>
              <li>Data retention</li>
            </ul>
          </div>
        </div>
        <div className="pt-8 flex flex-col text-center sm:flex-row justify-between items-center gap-4 text-body-sm">
          <p>© 2026 Make My Marriage. All rights reserved.</p>
          <p>Made for Indian weddings.</p>
        </div>
      </div>
    </footer>
  );
}
