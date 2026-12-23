import Link from 'next/link';

const events = [
  { name: 'Mehendi', date: '12 February', color: 'bg-secondary' },
  { name: 'Sangeet', date: '13 February', color: 'bg-on-tertiary-container' },
  { name: 'Wedding', date: '14 February', color: 'bg-primary-container' },
];

function WeddingPreview() {
  return (
    <div aria-hidden="true" className="w-full max-w-[460px] select-none text-on-surface">
      <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant/50 pb-4">
          <div>
            <p className="text-title-md">Riya &amp; Kabir&apos;s Wedding</p>
            <p className="mt-0.5 text-body-sm text-on-surface-variant">14 February 2027</p>
          </div>
          <span className="rounded-full bg-secondary-container px-2.5 py-1 text-label-sm whitespace-nowrap text-on-secondary-fixed">
            42 days to go
          </span>
        </div>
        <div className="py-3.5 [@media(max-height:760px)]:py-2">
          <div className="mb-1.5 flex justify-between text-label-md text-on-surface-variant">
            Planning progress
            <span className="text-primary-container">78%</span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-container">
            <div className="h-full w-[78%] rounded-full bg-primary-container" />
          </div>
        </div>
        <div className="space-y-2.5 pt-2 [@media(max-height:760px)]:space-y-1.5 [@media(max-height:760px)]:pt-0">
          <p className="text-label-sm tracking-wider text-on-surface-variant uppercase">
            Upcoming events
          </p>
          {events.map(({ name, date }) => (
            <div
              key={name}
              className="flex items-center gap-2.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-label-lg"
            >
              <span className="symbol text-[18px] text-primary-container">calendar_today</span>
              {name}
              <span className="ml-auto text-body-sm text-on-surface-variant">{date}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-outline-variant/50 pt-3.5 text-label-md text-on-surface-variant">
          Shared with both families
          <div className="flex -space-x-2 text-label-sm [&>span]:grid [&>span]:size-7 [&>span]:place-items-center [&>span]:rounded-full [&>span]:border-2 [&>span]:border-surface-container-lowest">
            <span className="bg-primary-fixed text-on-primary-fixed">R</span>
            <span className="bg-secondary-container text-on-secondary-fixed">K</span>
            <span className="bg-tertiary-fixed text-on-tertiary-fixed">A</span>
            <span className="bg-surface-container-high">+4</span>
          </div>
        </div>
      </div>
      <div className="relative -mt-6 mr-4 ml-auto flex w-[290px] items-center gap-4 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-4 py-3 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary-container text-primary-container">
            <span className="symbol text-[18px]">check_circle</span>
          </div>
          <div>
            <p className="text-label-sm text-secondary">Task completed</p>
            <p className="text-label-lg leading-tight">Wedding venue confirmed</p>
            <p className="text-body-sm text-on-surface-variant">By Kabir</p>
          </div>
        </div>
        <span className="ml-auto grid size-7 shrink-0 place-items-center rounded-full bg-primary-container text-label-sm text-on-primary">
          K
        </span>
      </div>
    </div>
  );
}

export function LoginBrandPanel() {
  return (
    <aside className="hidden w-1/2 flex-col justify-between gap-4 overflow-hidden bg-linear-to-br/srgb from-primary-container to-primary p-12 text-surface lg:flex xl:p-16 [@media(max-height:895px)]:py-4">
      <Link
        href="/"
        className="group inline-flex w-fit items-center gap-2.5 font-display text-headline-md tracking-tight"
      >
        <span className="grid size-7 place-items-center rounded-lg border border-surface/20 bg-surface/10 group-hover:bg-surface/15">
          <span aria-hidden="true" className="symbol text-[18px]">
            favorite
          </span>
        </span>
        Make My Marriage
      </Link>
      <div>
        <p className="mb-5 font-display text-display-lg [@media(max-height:840px)]:mb-2 [@media(max-height:840px)]:text-headline-lg">
          Every function.
          <br />
          Both families.
          <br />
          <em className="text-primary-fixed">One plan.</em>
        </p>
        <p className="max-w-md text-body-lg text-surface/80">
          Bring your family, celebrations and wedding plans together in one shared space.
        </p>
      </div>
      <WeddingPreview />
    </aside>
  );
}

function SignupWeddingPreview() {
  return (
    <div aria-hidden="true" className="relative max-w-md select-none text-on-surface">
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-[0_20px_44px_-12px_rgba(0,32,25,0.38)]">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-headline-sm">Riya &amp; Kabir&apos;s Wedding</p>
            <p className="mt-0.5 text-body-sm text-on-surface-variant">14 February 2027</p>
          </div>
          <span className="rounded-full bg-secondary-container/60 px-3 py-1 text-label-md whitespace-nowrap text-on-secondary-fixed-variant">
            42 days to go
          </span>
        </div>
        <div className="mb-2 flex items-center justify-between text-label-md text-on-surface-variant">
          Planning progress
          <span className="text-label-lg tracking-normal text-primary-container">78%</span>
        </div>
        <div className="mb-5 h-2 rounded-full bg-surface-container-high">
          <div className="h-full w-[78%] rounded-full bg-primary-container" />
        </div>
        <div className="space-y-2.5 border-t border-outline-variant/50 pt-4">
          {events.map(({ name, date, color }) => (
            <div key={name} className="flex items-center gap-2.5 text-label-lg">
              <span className={`size-2 rounded-full ${color}`} />
              {name}
              <span className="ml-auto text-body-sm text-on-surface-variant">{date}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute -right-6 -bottom-6 flex max-w-[270px] items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-4 py-3 shadow-[0_14px_32px_-6px_rgba(0,32,25,0.28)]">
        <div className="grid size-8 place-items-center rounded-full bg-secondary-container text-on-secondary-fixed-variant">
          <span className="symbol text-[18px]">check_circle</span>
        </div>
        <div>
          <p className="text-label-sm tracking-wider text-secondary uppercase">Task completed</p>
          <p className="text-label-md">Wedding venue confirmed</p>
          <p className="text-body-sm text-on-surface-variant">By Kabir</p>
        </div>
      </div>
    </div>
  );
}

export function SignupBrandPanel() {
  return (
    <aside
      className="hidden w-1/2 flex-col justify-between bg-primary-container p-14 text-surface lg:flex xl:p-20"
      style={{
        backgroundImage:
          'radial-gradient(circle at 85% 15%, rgb(166 207 193 / 12%), transparent 55%), radial-gradient(circle at 10% 90%, rgb(0 32 25 / 35%), transparent 60%)',
      }}
    >
      <Link
        href="/"
        className="flex w-fit items-center gap-3 font-display text-headline-md tracking-tight"
      >
        <span className="grid size-9 place-items-center rounded-lg border border-surface/20 bg-surface/10">
          <span aria-hidden="true" className="symbol text-[20px]">
            favorite
          </span>
        </span>
        Make My Marriage
      </Link>
      <div className="my-auto max-w-xl py-8">
        <p className="mb-5 font-display text-display-lg">
          Every function. Both families. <em className="text-primary-fixed">One plan.</em>
        </p>
        <p className="mb-10 max-w-md text-body-lg text-primary-fixed-dim">
          Bring your family, celebrations and wedding plans together in one shared space.
        </p>
        <SignupWeddingPreview />
      </div>
      <div className="h-4" />
    </aside>
  );
}
