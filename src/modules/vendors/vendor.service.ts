import 'server-only';
import { vendorCriteria, type VendorQuery } from '@/modules/vendors/vendor.schema';
import type { VendorListing } from '@/modules/vendors/vendor.types';
import type { TeamAccount } from '@/server/auth/session';
import {
  resolveGeoapifyCenters,
  searchGeoapifyPlaces,
  type GeoCenter,
} from '@/server/integrations/geoapify/places';
import { searchPlaces } from '@/server/integrations/google/places';
import { searchMapplsPlaces } from '@/server/integrations/mappls/places';
import { limitAttempts } from '@/server/security/auth-limits';

export type VendorProvider = 'google' | 'mappls' | 'geoapify';

const MAX_COMBINED_RESULTS = 30;

function normalizeVendorKey(listing: VendorListing): string {
  const cleanName = listing.name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const cleanArea = listing.address
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .join(' ');
  return `${cleanName}|${cleanArea}`;
}

/**
 * Merge vendor listings from multiple providers in priority order, deduplicating matching shops
 * while keeping the richest contact details (phone, website, address) and combining attributions.
 */
export function mergeVendorListings(batches: VendorListing[][]): VendorListing[] {
  const byKey = new Map<string, VendorListing>();
  for (const batch of batches) {
    for (const item of batch) {
      const key = normalizeVendorKey(item);
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { ...item, attributions: [...item.attributions] });
        continue;
      }
      if (!existing.phone && item.phone) existing.phone = item.phone;
      if (!existing.website && item.website) existing.website = item.website;
      if (item.address.length > existing.address.length) existing.address = item.address;
      for (const attr of item.attributions) {
        if (!existing.attributions.some((a) => a.label === attr.label)) {
          existing.attributions.push(attr);
        }
      }
    }
  }
  return [...byKey.values()].slice(0, MAX_COMBINED_RESULTS);
}

export async function findVendors(account: TeamAccount, query: VendorQuery) {
  if (!account.membership || account.localOnly) return { state: 'restricted' } as const;
  if (!Object.keys(query).length) return { state: 'initial' } as const;
  const criteria = vendorCriteria(query);
  if (!criteria) return { state: 'invalid' } as const;

  const googleKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  const mapplsKey = process.env.MAPPLS_API_KEY?.trim();
  const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();

  if (!googleKey && !mapplsKey && !geoapifyKey) {
    return { state: 'external', criteria } as const;
  }

  try {
    if (
      await limitAttempts(
        'vendor-search:' + account.membership.weddingId + ':' + account.user.id,
        30,
      )
    ) {
      return { state: 'limited', criteria } as const;
    }

    if (googleKey) {
      const vendors = await searchPlaces(criteria.textQuery, googleKey);
      return {
        state: 'ready',
        provider: 'google' as VendorProvider,
        providers: ['google'] as VendorProvider[],
        criteria,
        vendors,
      } as const;
    }

    // Resolve area coordinates once when Geoapify is configured so Mappls gets accurate
    // Indian neighborhood centers (e.g. Tandalja, Vadodara) and cleanly skips non-India cities.
    let centers: GeoCenter[] | undefined;
    if (geoapifyKey) {
      try {
        centers = await resolveGeoapifyCenters(criteria.area, geoapifyKey);
      } catch {
        centers = undefined;
      }
    }
    const primaryCenter = centers?.[0] ?? null;

    // Run configured free providers in parallel (Mappls → Geoapify priority)
    // so Indian neighborhoods and global cities get the richest deduplicated results.
    const tasks: { name: VendorProvider; promise: Promise<VendorListing[]> }[] = [];
    if (
      mapplsKey &&
      (!primaryCenter || !primaryCenter.countryCode || primaryCenter.countryCode === 'in')
    ) {
      tasks.push({
        name: 'mappls',
        promise: searchMapplsPlaces(criteria.service, criteria.area, mapplsKey, primaryCenter),
      });
    }
    if (geoapifyKey) {
      tasks.push({
        name: 'geoapify',
        promise: searchGeoapifyPlaces(criteria.service, criteria.area, geoapifyKey, centers),
      });
    }

    const settled = await Promise.allSettled(tasks.map((task) => task.promise));
    const fulfilledBatches: VendorListing[][] = [];
    const activeProviders: VendorProvider[] = [];

    settled.forEach((result, index) => {
      if (result.status !== 'fulfilled') return;
      fulfilledBatches.push(result.value);
      const task = tasks[index];
      if (task && result.value.length > 0) activeProviders.push(task.name);
    });

    if (fulfilledBatches.length === 0) {
      return { state: 'unavailable', criteria } as const;
    }

    const vendors = mergeVendorListings(fulfilledBatches);
    const providers: VendorProvider[] =
      activeProviders.length > 0 ? activeProviders : tasks.map((task) => task.name);

    return {
      state: 'ready',
      provider: providers[0] ?? 'geoapify',
      providers,
      criteria,
      vendors,
    } as const;
  } catch {
    return { state: 'unavailable', criteria } as const;
  }
}
