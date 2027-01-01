'use client';

import { useState } from 'react';
import { fieldLimit } from '@/modules/vendors/vendor.schema';

const services = [
  'Photographers',
  'Venues',
  'Caterers',
  'Decorators',
  'Makeup artists',
  'Florists',
  'Mehendi artists',
];
const field =
  'min-h-11 sm:min-h-12 w-full rounded-xl border border-outline-variant pl-10 pr-3 text-base sm:text-sm font-normal focus-visible:outline-2 focus-visible:outline-secondary';

export function VendorSearch({ service, area }: { service: string; area: string }) {
  const [term, setTerm] = useState(service);
  return (
    <form
      id="vendor-search"
      action="/vendors"
      method="get"
      className="grid grid-cols-1 items-end gap-4 rounded-2xl border border-outline-variant bg-white p-4 text-sm font-semibold shadow-[0_4px_16px_#183e350a] sm:p-6 md:grid-cols-[1fr_1fr_auto]"
    >
      <label>
        Service
        <span className="relative mt-1.5 block">
          <span
            aria-hidden
            className="symbol absolute top-1/2 left-3 -translate-y-1/2 text-xl text-on-surface-variant"
          >
            search
          </span>
          <input
            name="service"
            required
            pattern=".*\S.*"
            maxLength={fieldLimit}
            className={field}
            placeholder="e.g. Florists, Mehendi artists"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
          />
        </span>
      </label>
      <div
        role="group"
        aria-label="Quick picks"
        className="flex items-center gap-2 overflow-x-auto text-xs font-medium whitespace-nowrap md:order-last md:col-span-full md:flex-wrap"
      >
        <span className="mr-1 hidden md:inline">Quick picks</span>
        {services.map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={term === label}
            onClick={() => setTerm(label)}
            className="min-h-8 cursor-pointer rounded-full border border-outline-variant bg-surface-container-low px-3 text-on-surface-variant hover:border-primary aria-pressed:border-primary-container aria-pressed:bg-primary-container aria-pressed:text-white"
          >
            {label}
          </button>
        ))}
      </div>
      <label>
        City or locality
        <span className="relative mt-1.5 block">
          <span
            aria-hidden
            className="symbol absolute top-1/2 left-3 -translate-y-1/2 text-xl text-on-surface-variant"
          >
            location_on
          </span>
          <input
            name="area"
            required
            pattern=".*\S.*"
            maxLength={fieldLimit}
            className={field}
            placeholder="Any city worldwide (e.g. Jaipur, Mumbai, London)"
            defaultValue={area}
          />
        </span>
      </label>
      <button className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-8 text-white hover:bg-primary xl:px-12">
        Search
      </button>
    </form>
  );
}
