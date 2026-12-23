import Image from 'next/image';
export function GuestExperience() {
  return (
    <section className="py-20 md:py-24 bg-secondary-container/30" id="guest-experience">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="p-5 rounded-[24px] bg-surface-container-lowest border border-outline-variant/70 shadow-ambient space-y-4">
              <div className="text-center pt-2 pb-3 border-b border-outline-variant/40">
                <p className="text-label-sm uppercase tracking-widest text-secondary">
                  YOU ARE INVITED
                </p>
                <h3 className="font-display text-headline-md text-on-surface mt-1">
                  Riya &amp; Kabir
                </h3>
                <p className="text-body-sm text-on-surface-variant mt-1">14 February 2027</p>
                <p className="text-body-sm text-on-surface-variant">Ahmedabad, Gujarat</p>
              </div>
              <div className="space-y-2 text-body-sm">
                <p className="text-label-sm uppercase text-outline">Invited Functions</p>
                <div className="p-2.5 rounded-xl bg-surface-container-low">Mehendi · 12 Feb</div>
                <div className="p-2.5 rounded-xl bg-surface-container-low">Sangeet · 13 Feb</div>
                <div className="p-2.5 rounded-xl bg-surface-container-low">Wedding · 14 Feb</div>
              </div>
            </div>

            <div className="p-5 rounded-[24px] bg-surface-container-lowest border border-outline-variant/70 shadow-ambient space-y-4">
              <p className="text-label-sm uppercase tracking-wider text-outline">Event-wise RSVP</p>
              <div className="p-3 rounded-xl bg-surface-container-low space-y-2">
                <p className="text-label-lg text-on-surface">Mehendi — 12 Feb</p>
                <div className="flex gap-2">
                  <span className="flex-1 text-center py-1.5 rounded-lg bg-primary-container text-on-primary text-label-sm">
                    Attending
                  </span>
                  <span className="flex-1 text-center py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface-variant text-label-sm">
                    Not attending
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low space-y-2">
                <p className="text-label-lg text-on-surface">Reception — 15 Feb</p>
                <div className="flex gap-2">
                  <span className="flex-1 text-center py-1.5 rounded-lg bg-primary-container text-on-primary text-label-sm">
                    Attending
                  </span>
                  <span className="flex-1 text-center py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface-variant text-label-sm">
                    Not attending
                  </span>
                </div>
              </div>
              <div className="w-full py-2.5 rounded-xl border border-outline-variant text-label-md text-primary flex items-center justify-center gap-1.5">
                <span aria-hidden="true" className="symbol text-[16px]">
                  directions
                </span>
                Venue directions
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <p className="text-label-sm uppercase tracking-widest text-secondary">
              FOR YOUR GUESTS
            </p>
            <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-surface">
              A seamless experience for every guest.
            </h2>
            <p className="text-body-lg text-on-surface-variant">
              Share event details and collect RSVPs through one private invitation link.
            </p>
            <ul className="space-y-2.5 pt-1 text-body-md text-on-surface">
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                  check
                </span>{' '}
                Personalised digital invitations
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                  check
                </span>{' '}
                Event-wise RSVP
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                  check
                </span>{' '}
                Venue details and directions
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                  check
                </span>{' '}
                Private live streaming access
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="symbol text-[18px] text-primary-container">
                  check
                </span>{' '}
                Shared wedding albums
              </li>
            </ul>
            <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/60 inline-block">
              <p className="text-label-lg text-primary-container">
                No guest accounts. No app downloads. Just a private link.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function WeddingMemories() {
  return (
    <section className="py-20 md:py-24">
      <div className="mx-auto max-w-[1200px] px-6 space-y-12">
        <div className="max-w-2xl">
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-surface">
            The celebration ends. The memories stay.
          </h2>
          <p className="text-body-lg text-on-surface-variant mt-3">
            Collect photos from every function and share them with the people who mattered.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Image
                className="w-full h-52 object-cover rounded-2xl border border-outline-variant/50"
                alt="Guests celebrating a courtyard Mehendi"
                src="/home/mehendi.jpg"
                width={512}
                height={286}
                unoptimized
              />
              <Image
                className="w-full h-52 object-cover rounded-2xl border border-outline-variant/50"
                alt="Wedding party beneath a floral mandap"
                src="/home/ceremony.jpg"
                width={512}
                height={279}
                unoptimized
              />
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="symbol text-primary-container">
                  photo_library
                </span>
                <div>
                  <p className="text-label-lg text-on-surface">Guest photo submissions</p>
                  <p className="text-body-sm text-on-surface-variant">
                    Approve photos before sharing · Individual downloads enabled
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                6-month gallery availability
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 rounded-2xl bg-surface-container-low border border-outline-variant/60 space-y-4">
            <h3 className="text-headline-sm text-on-surface">Bring distant loved ones closer.</h3>
            <p className="text-body-md text-on-surface-variant">
              Share a private viewing link so loved ones can join from anywhere.
            </p>
            <div className="relative rounded-xl overflow-hidden border border-outline-variant/50">
              <Image
                className="w-full h-44 object-cover"
                alt="An evening wedding reception"
                src="/home/reception.jpg"
                width={512}
                height={286}
                unoptimized
              />
              <div className="absolute inset-0 bg-primary/25 flex items-center justify-center">
                <span className="w-12 h-12 rounded-full bg-surface-container-lowest/90 text-primary-container flex items-center justify-center shadow-xs">
                  <span aria-hidden="true" className="symbol text-[24px]">
                    play_arrow
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const protections = [
  ['lock', 'Private invitations', 'Accessible only via unique family links.'],
  [
    'admin_panel_settings',
    'Controlled team access',
    'Organiser and Admin roles for both families.',
  ],
  ['verified', 'Photo approvals', 'Approve guest uploads before sharing in albums.'],
  ['schedule', 'Transparent data retention', 'Clear 6-month gallery access and export.'],
];
export function Privacy() {
  return (
    <section className="py-16 md:py-20 bg-surface-container-low/60">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Your wedding. Your privacy.
          </h2>
          <p className="text-body-lg text-on-surface-variant mt-2">
            Stay in control of your wedding information, family access and shared memories.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {protections.map(([icon, title, description]) => (
            <div
              key={title}
              className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60"
            >
              <span className="symbol block text-primary-container mb-3" aria-hidden="true">
                {icon}
              </span>
              <h3 className="text-label-lg">{title}</h3>
              <p className="text-body-sm text-on-surface-variant mt-1">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
