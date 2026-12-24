import Link from 'next/link';

export function FamilyPlanning({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <section className="py-20 md:py-24 bg-primary-container text-on-primary">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-label-sm uppercase tracking-widest text-primary-fixed-dim">
              BETTER TOGETHER
            </p>
            <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-primary">
              A wedding is planned together.
            </h2>
            <p className="text-body-lg text-primary-fixed/85">
              Bring both families into one shared workspace to divide tasks and decide together.
            </p>
            <ul className="space-y-3 pt-2">
              <li className="flex items-center gap-3 text-body-md text-on-primary">
                <span aria-hidden="true" className="symbol text-primary-fixed-dim text-[20px]">
                  check_circle
                </span>
                <span>One shared wedding workspace</span>
              </li>
              <li className="flex items-center gap-3 text-body-md text-on-primary">
                <span aria-hidden="true" className="symbol text-primary-fixed-dim text-[20px]">
                  check_circle
                </span>
                <span>Clear responsibilities for everyone</span>
              </li>
              <li className="flex items-center gap-3 text-body-md text-on-primary">
                <span aria-hidden="true" className="symbol text-primary-fixed-dim text-[20px]">
                  check_circle
                </span>
                <span>Organiser and Admin access</span>
              </li>
            </ul>
            <div className="pt-4">
              <Link
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-surface text-primary-container text-label-lg hover:bg-surface-container-low transition-all duration-200 motion-safe:active:scale-95"
                href={signedIn ? '/account' : '/signup'}
              >
                {signedIn ? 'Open your account' : 'Start planning together'}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="p-6 rounded-2xl bg-surface-container-lowest text-on-surface shadow-dashboard space-y-6">
              <div>
                <p className="text-label-sm uppercase tracking-wider text-outline mb-3">
                  Team Members
                </p>
                <div className="grid min-[360px]:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between">
                    <span className="text-label-lg">Riya</span>
                    <span className="text-label-sm text-secondary">Organiser</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between">
                    <span className="text-label-lg">Kabir</span>
                    <span className="text-label-sm text-secondary">Organiser</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between">
                    <span className="text-label-lg">Arjun</span>
                    <span className="text-label-sm text-on-surface-variant">Admin</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between">
                    <span className="text-label-lg">Meera</span>
                    <span className="text-label-sm text-on-surface-variant">Admin</span>
                  </div>
                </div>
              </div>
              <div>
                <p className="text-label-sm uppercase tracking-wider text-outline mb-3">
                  Task Assignment
                </p>
                <div className="divide-y divide-outline-variant/40 text-body-sm">
                  <div className="py-2.5 flex gap-2 items-center justify-between">
                    <span className="text-on-surface">
                      Confirm wedding venue — <span className="text-on-surface-variant">Kabir</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-sm">
                      Completed
                    </span>
                  </div>
                  <div className="py-2.5 flex gap-2 items-center justify-between">
                    <span className="text-on-surface">
                      Finalise invitation cards —{' '}
                      <span className="text-on-surface-variant">Riya</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                      Pending
                    </span>
                  </div>
                  <div className="py-2.5 flex gap-2 items-center justify-between">
                    <span className="text-on-surface">
                      Confirm photographer — <span className="text-on-surface-variant">Arjun</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-sm">
                      Completed
                    </span>
                  </div>
                  <div className="py-2.5 flex gap-2 items-center justify-between">
                    <span className="text-on-surface">
                      Review decorations — <span className="text-on-surface-variant">Meera</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                      Pending
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const steps = [
  ['Create your wedding', 'Start with tentative details and update dates or venues anytime.'],
  ['Bring your family together', 'Invite family members, pick your functions, and assign roles.'],
  ['Plan and celebrate', 'Send invites, track RSVPs, log payments, and coordinate events.'],
  ['Preserve your memories', 'Collect photos, share event albums, and thank your guests.'],
];
export function HowItWorks() {
  return (
    <section className="py-20 md:py-24 bg-surface" id="how-it-works">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="max-w-2xl mb-14">
          <p className="text-label-sm uppercase tracking-widest text-secondary mb-3">
            GETTING STARTED
          </p>
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-surface">
            From the first plan to the final celebration.
          </h2>
          <p className="text-body-lg text-on-surface-variant mt-3">
            Get started in a few simple steps.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {steps.map(([title, description], index) => (
            <div key={title} className="space-y-3">
              <span className="text-label-sm text-on-tertiary-container tracking-widest">
                STEP 0{index + 1}
              </span>
              <h3 className="mt-3 text-headline-sm">{title}</h3>
              <p className="text-body-md text-on-surface-variant">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
