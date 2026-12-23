export function SharedWorkspace() {
  return (
    <section className="py-20 md:py-24 bg-surface-container-low/60">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-label-sm uppercase tracking-widest text-secondary">
              ONE UNIFIED WORKSPACE
            </p>
            <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Wedding planning shouldn&apos;t feel like a full-time job.
            </h2>
            <p className="text-body-lg text-on-surface-variant">
              Guest lists in spreadsheets, updates in WhatsApp, payments in notebooks. Stop juggling
              scattered tools.
            </p>
            <div className="border-l-2 border-primary-container pl-4 py-0.5">
              <p className="font-display text-headline-md text-primary-container">
                Make My Marriage brings everything together.
              </p>
            </div>
          </div>
          <div className="lg:col-span-6 relative">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <p className="text-label-sm uppercase tracking-wider text-secondary">
                    Guest List
                  </p>
                  <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                    group
                  </span>
                </div>
                <div className="space-y-2.5 text-body-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary flex items-center justify-center text-label-sm">
                        K
                      </span>
                      <span className="font-medium text-on-surface">Kapoor Family</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-sm">
                      Attending
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center text-label-sm">
                        V
                      </span>
                      <span className="text-on-surface-variant">Verma Family</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                      Awaiting
                    </span>
                  </div>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <p className="text-label-sm uppercase tracking-wider text-secondary">
                    Payment Record
                  </p>
                  <span className="w-7 h-7 rounded-lg bg-secondary-container/50 text-primary-container flex items-center justify-center">
                    <span aria-hidden="true" className="symbol text-[16px]">
                      payments
                    </span>
                  </span>
                </div>
                <div>
                  <p className="text-headline-sm text-on-surface tracking-tight">₹30,000</p>
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-body-sm text-on-surface-variant">Venue deposit · Kabir</p>
                    <span className="px-2 py-0.5 rounded-full bg-secondary-container/60 text-on-secondary-fixed-variant text-label-sm">
                      Paid
                    </span>
                  </div>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient flex flex-col justify-between gap-3">
                <p className="text-label-sm uppercase tracking-wider text-secondary">
                  Event Reminder
                </p>
                <div className="flex items-center gap-3">
                  <div className="px-2.5 py-1.5 rounded-xl bg-surface-container-low border border-outline-variant/50 text-center shrink-0">
                    <p className="text-label-sm text-secondary leading-none">12</p>
                    <p className="text-label-sm uppercase text-on-surface-variant mt-0.5">FEB</p>
                  </div>
                  <div>
                    <p className="text-label-lg text-on-surface">Mehendi</p>
                    <p className="text-body-sm text-on-surface-variant flex items-center gap-1 mt-0.5">
                      <span
                        aria-hidden="true"
                        className="symbol text-[14px] text-primary-container"
                      >
                        schedule
                      </span>
                      4:00 PM · Courtyard
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <p className="text-label-sm uppercase tracking-wider text-secondary">
                    Photo Collection
                  </p>
                  <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                    photo_library
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center -space-x-2 shrink-0">
                    <span className="w-7 h-7 rounded-lg bg-secondary-container border border-surface-container-lowest flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="symbol text-[14px] text-primary-container"
                      >
                        photo
                      </span>
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-primary-fixed-dim/60 border border-surface-container-lowest flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="symbol text-[14px] text-primary-container"
                      >
                        celebration
                      </span>
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-tertiary-fixed border border-surface-container-lowest flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="symbol text-[14px] text-on-tertiary-fixed"
                      >
                        favorite
                      </span>
                    </span>
                  </div>
                  <div>
                    <p className="text-label-lg text-on-surface">Sangeet Album</p>
                    <p className="text-body-sm text-on-surface-variant">142 photos</p>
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

export function PlanningFeatures() {
  return (
    <section className="py-20 md:py-24" id="features">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="max-w-2xl mb-12">
          <p className="text-label-sm uppercase tracking-widest text-secondary mb-3">
            ALL THE ESSENTIALS
          </p>
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Everything your wedding needs, in one place.
          </h2>
          <p className="text-body-lg text-on-surface-variant mt-3">
            Plan every function, coordinate with family, and track what matters.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
          <div className="md:col-span-4 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient flex flex-col justify-between">
            <div>
              <h3 className="text-headline-sm text-on-surface">
                Every event, perfectly organised.
              </h3>
              <p className="text-body-md text-on-surface-variant mt-1.5 max-w-lg">
                Organise Mehendi, Sangeet, Nikah, and Reception in one timeline.
              </p>
            </div>
            <div className="mt-6 p-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/40 space-y-3">
              <div className="flex flex-wrap gap-1 items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-secondary"></span>
                  <span className="text-label-lg text-on-surface">Mehendi</span>
                </div>
                <span className="text-body-sm text-on-surface-variant">12 Feb · 4:00 PM</span>
              </div>
              <div className="flex flex-wrap gap-1 items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-on-tertiary-container"></span>
                  <span className="text-label-lg text-on-surface">Sangeet</span>
                </div>
                <span className="text-body-sm text-on-surface-variant">13 Feb · 7:30 PM</span>
              </div>
              <div className="flex flex-wrap gap-1 items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary-container"></span>
                  <span className="text-label-lg text-on-surface">Wedding &amp; Reception</span>
                </div>
                <span className="text-body-sm text-on-surface-variant">14–15 Feb</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient flex flex-col justify-between">
            <div>
              <h3 className="text-headline-sm text-on-surface">Know what needs to happen next.</h3>
              <p className="text-body-md text-on-surface-variant mt-1.5">
                Assign tasks, set deadlines, and track progress.
              </p>
            </div>
            <div className="mt-6 space-y-2.5">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-container-low/70">
                <span className="text-body-sm text-on-surface">Finalise menu</span>
                <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-sm">
                  Kabir
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-container-low/70">
                <span className="text-body-sm text-on-surface">Book florist</span>
                <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                  Meera
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-3 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient">
            <h3 className="text-headline-sm text-on-surface">
              Your entire guest list, simplified.
            </h3>
            <p className="text-body-md text-on-surface-variant mt-1.5">
              Track family invitations and RSVPs for every function.
            </p>
            <div className="mt-5 border border-outline-variant/50 rounded-xl overflow-hidden text-left">
              <div className="flex items-center justify-between px-3.5 py-2.5 bg-surface-container-low text-body-sm">
                <span className="font-medium text-on-surface">Sharma Family</span>
                <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-sm">
                  Attending
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 border-t border-outline-variant/40 text-body-sm">
                <span className="font-medium text-on-surface">Mehta Family</span>
                <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                  Awaiting
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-3 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient">
            <h3 className="text-headline-sm text-on-surface">Every payment accounted for.</h3>
            <p className="text-body-md text-on-surface-variant mt-1.5">
              Log payments, see who paid, and track total spend.
            </p>
            <div className="mt-5 space-y-2 text-body-sm">
              <div className="flex justify-between py-1.5 border-b border-outline-variant/40">
                <span className="text-on-surface-variant">Venue deposit</span>
                <span className="font-medium text-on-surface">₹30,000</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-outline-variant/40">
                <span className="text-on-surface-variant">Flowers</span>
                <span className="font-medium text-on-surface">₹8,500</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-outline-variant/40">
                <span className="text-on-surface-variant">Photography</span>
                <span className="font-medium text-on-surface">₹16,500</span>
              </div>
              <div className="flex justify-between pt-1.5 text-label-lg text-primary-container">
                <span>Total paid</span>
                <span>₹55,000</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient">
            <h3 className="text-headline-sm text-on-surface">
              Your wedding, beautifully presented.
            </h3>
            <p className="text-body-md text-on-surface-variant mt-1.5">
              A personalised digital space for your celebrations.
            </p>
            <div className="mt-5 p-3.5 rounded-xl bg-surface-container-low text-center border border-outline-variant/40">
              <p className="font-display text-headline-md text-primary-container">
                Riya &amp; Kabir
              </p>
              <p className="text-body-sm text-on-surface-variant">14 February 2027 · Ahmedabad</p>
            </div>
          </div>

          <div className="md:col-span-2 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient">
            <h3 className="text-headline-sm text-on-surface">
              Find the right people for your big day.
            </h3>
            <p className="text-body-md text-on-surface-variant mt-1.5">
              Discover curated photographers, decorators, and more nearby.
            </p>
            <div className="mt-5 p-3 rounded-xl bg-surface-container-low border border-outline-variant/40 flex items-center gap-3">
              <span aria-hidden="true" className="symbol text-primary-container">
                location_on
              </span>
              <div>
                <p className="text-label-lg text-on-surface">18 curated vendors</p>
                <p className="text-body-sm text-on-surface-variant">Near Ahmedabad, Gujarat</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient">
            <h3 className="text-headline-sm text-on-surface">One invitation for every family.</h3>
            <p className="text-body-md text-on-surface-variant mt-1.5">
              Send personalised invites and collect event-wise RSVPs.
            </p>
            <div className="mt-5 p-3 rounded-xl bg-secondary-container/40 flex flex-wrap gap-1 items-center justify-between">
              <span className="text-body-sm text-on-secondary-fixed-variant">
                120 invitations delivered
              </span>
              <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                mark_email_read
              </span>
            </div>
          </div>

          <div className="md:col-span-6 p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-ambient flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-lg">
              <h3 className="text-headline-sm text-on-surface">
                Every memory, beautifully organised.
              </h3>
              <p className="text-body-md text-on-surface-variant mt-1.5">
                Collect, approve, and share photos in event-specific albums.
              </p>
            </div>
            <div className="flex max-[360px]:flex-wrap items-center gap-3">
              <span className="px-3.5 py-2 rounded-xl bg-surface-container-low text-label-md text-on-surface">
                Mehendi (64)
              </span>
              <span className="px-3.5 py-2 rounded-xl bg-surface-container-low text-label-md text-on-surface">
                Sangeet (142)
              </span>
              <span className="px-3.5 py-2 rounded-xl bg-surface-container-low text-label-md text-on-surface">
                Wedding (218)
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
