import type { TeamAccount } from '@/server/auth/session';
import type { VendorQuery } from '@/modules/vendors/vendor.schema';
import { findVendors } from '@/modules/vendors/vendor.service';

const panel = 'rounded-2xl border border-outline-variant bg-white p-4 sm:p-6';
const notices = {
  initial: [
    'Search for wedding vendors',
    'Enter a service or pick a category above, then add your city or locality.',
    'storefront',
  ],
  restricted: [
    'Wedding setup required',
    'Finish wedding setup with a verified account to search for vendors.',
    'lock',
  ],
  invalid: [
    'Check your search',
    'Enter a service and city or locality, up to 100 characters each.',
    'search_off',
  ],
  unavailable: [
    'Vendor search is temporarily unavailable',
    'We couldn’t connect to the vendor directory. Try again in a moment or search directly on Google Maps.',
    'cloud_off',
  ],
  external: [
    'Continue on Google Maps',
    'Open your search in Google Maps to see businesses and contact details.',
    'map',
  ],
  limited: [
    'Search limit reached',
    'Try again in 15 minutes or continue in Google Maps.',
    'schedule',
  ],
  ready: [
    'No exact vendors found',
    'OpenStreetMap has limited listings for this category here. Continue on Google Maps for verified local businesses, reviews, and phone numbers.',
    'search_off',
  ],
};

export function VendorLoading({ area }: { area: string }) {
  return (
    <div role="status" className="space-y-5 [overflow-wrap:anywhere]">
      <p className="flex items-center gap-3 text-sm">
        <span
          aria-hidden
          className="size-4 shrink-0 rounded-full border-2 border-primary border-t-transparent motion-safe:animate-spin"
        />
        Searching for vendors in {area}…
      </p>
      <div aria-hidden className="grid gap-5 motion-safe:animate-pulse md:grid-cols-2">
        {[0, 1].map((i) => (
          <div className={panel + ' space-y-4'} key={i}>
            <div className="h-5 w-2/3 rounded bg-surface-container" />
            <div className="h-3 rounded bg-surface-container" />
            <div className="h-3 w-1/2 rounded bg-surface-container" />
            <div className="mt-8 ml-auto h-4 w-1/3 rounded bg-surface-container" />
          </div>
        ))}
      </div>
    </div>
  );
}

const PROVIDER_LINKS = {
  google: { label: 'Google Maps', href: 'https://maps.google.com/' },
  mappls: { label: 'Mappls', href: 'https://www.mappls.com/' },
  geoapify: { label: 'Geoapify', href: 'https://www.geoapify.com/' },
} as const;

export async function VendorResults({
  account,
  query,
}: {
  account: TeamAccount;
  query: VendorQuery;
}) {
  const result = await findVendors(account, query);
  const criteria = 'criteria' in result ? result.criteria : null;
  const vendors = result.state === 'ready' ? result.vendors : [];
  const providers = result.state === 'ready' ? result.providers : (['google'] as const);
  const isGoogleOnly = providers.length === 1 && providers[0] === 'google';
  const [title, description, icon] = notices[result.state];
  const failed = result.state === 'unavailable';
  return (
    <section
      aria-live="polite"
      aria-label="Vendor results"
      className="space-y-4 [overflow-wrap:anywhere]"
    >
      {!vendors.length ? (
        <div
          className={
            panel +
            ' flex flex-col items-center gap-4 text-center py-10 sm:py-16 ' +
            (failed ? 'border-amber-300' : '')
          }
        >
          <span
            aria-hidden
            className={
              'symbol grid size-12 place-items-center rounded-full border text-2xl ' +
              (failed
                ? 'border-amber-300 bg-amber-100 text-amber-900'
                : 'border-outline-variant bg-surface-container-low text-primary')
            }
          >
            {icon}
          </span>
          <h2 className="font-display text-headline-md text-primary">
            {title}
            {result.state === 'ready' && ' for ' + criteria?.textQuery}
          </h2>
          <p className="max-w-lg text-sm leading-relaxed text-on-surface-variant">{description}</p>
          {criteria && (
            <div className="flex flex-wrap justify-center gap-3 text-sm font-semibold">
              {failed && (
                <button
                  form="vendor-search"
                  type="submit"
                  className="cursor-pointer rounded-lg bg-primary-container px-6 py-3 text-white"
                >
                  Try again
                </button>
              )}
              <a
                href={criteria.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-outline-variant px-5 py-3 text-primary hover:bg-surface-container-low"
              >
                Search on Google Maps <span aria-hidden>↗</span>
              </a>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold sm:text-lg">
                {vendors.length} {vendors.length === 1 ? 'vendor' : 'vendors'} found
                <span className="hidden sm:inline"> in {criteria?.area}</span>
              </h2>
              {!isGoogleOnly && (
                <p className="text-xs text-on-surface-variant">
                  Combined from {providers.map((p) => PROVIDER_LINKS[p].label).join(' + ')} — some
                  smaller local shops may still appear only on Google Maps.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
              {criteria && !isGoogleOnly && (
                <a
                  href={criteria.maps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary underline"
                >
                  More on Google Maps <span aria-hidden>↗</span>
                </a>
              )}
              <span translate="no">
                Powered by{' '}
                {providers.map((p, index) => (
                  <span key={p}>
                    {index > 0 && ' & '}
                    <a
                      href={PROVIDER_LINKS[p].href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      {PROVIDER_LINKS[p].label}
                    </a>
                  </span>
                ))}
              </span>
            </div>
          </div>
          <ul className="grid gap-3 md:grid-cols-2 md:gap-6">
            {vendors.map((v) => (
              <li
                key={v.id}
                className={panel + ' flex flex-col gap-3 text-sm text-on-surface-variant'}
              >
                <div className="flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap">
                  <h3 className="flex-1 text-lg font-bold text-on-surface sm:text-xl">{v.name}</h3>
                  {v.address && (
                    <p className="flex gap-2 sm:order-last sm:w-full">
                      <span aria-hidden className="symbol hidden text-lg sm:inline">
                        location_on
                      </span>
                      {v.address}
                    </p>
                  )}
                  {v.rating !== null && (
                    <span className="rounded-full bg-secondary-container px-2.5 py-1 text-xs font-medium text-primary sm:bg-surface-container-low">
                      {v.rating} ★{' '}
                      {v.count && '(' + v.count + (v.count === 1 ? ' review)' : ' reviews)')}
                    </span>
                  )}
                </div>
                {(v.phone || v.website) && (
                  <div className="space-y-2 border-t border-outline-variant pt-3 sm:border-none sm:pt-0">
                    {v.phone && (
                      <a
                        href={'tel:' + v.phone.replace(/[^+0-9]/g, '')}
                        className="flex items-center gap-2 hover:underline"
                      >
                        <span className="symbol text-lg" aria-hidden>
                          call
                        </span>
                        {v.phone}
                      </a>
                    )}
                    {v.website && (
                      <a
                        href={v.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-secondary underline"
                      >
                        <span className="symbol text-lg" aria-hidden>
                          language
                        </span>
                        {new URL(v.website).hostname}
                      </a>
                    )}
                  </div>
                )}
                {v.attributions.map(({ label, href }, index) => (
                  <small key={index}>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline"
                      >
                        {label}
                      </a>
                    ) : (
                      label
                    )}
                  </small>
                ))}
                <a
                  href={v.directions}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-auto rounded-xl bg-surface-container-low p-3 font-semibold text-primary hover:underline sm:rounded-none sm:border-t sm:border-outline-variant sm:bg-white sm:px-0 sm:pb-0 sm:text-right"
                >
                  Google Maps directions <span aria-hidden>↗</span>
                </a>
              </li>
            ))}
          </ul>
          <footer className="hidden justify-between border-t border-outline-variant pt-5 text-xs text-on-surface-variant sm:flex">
            {isGoogleOnly
              ? 'Business listings, addresses and ratings are provided via Google Maps.'
              : `Business listings and addresses are combined from ${providers
                  .map((p) => PROVIDER_LINKS[p].label)
                  .join(', ')}.`}
            <span translate="no">
              Powered by {providers.map((p) => PROVIDER_LINKS[p].label).join(' & ')}
            </span>
          </footer>
        </>
      )}
    </section>
  );
}
