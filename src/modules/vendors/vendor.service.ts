import 'server-only';
import { vendorCriteria, type VendorQuery } from '@/modules/vendors/vendor.schema';
import type { TeamAccount } from '@/server/auth/session';
import { searchPlaces } from '@/server/integrations/google/places';
import { limitAttempts } from '@/server/security/auth-limits';

export async function findVendors(account: TeamAccount, query: VendorQuery) {
  if (!account.membership || account.localOnly) return { state: 'restricted' } as const;
  if (!Object.keys(query).length) return { state: 'initial' } as const;
  const criteria = vendorCriteria(query);
  if (!criteria) return { state: 'invalid' } as const;
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) return { state: 'external', criteria } as const;
  try {
    if (
      await limitAttempts(
        'vendor-search:' + account.membership.weddingId + ':' + account.user.id,
        30,
      )
    )
      return { state: 'limited', criteria } as const;
    const vendors = await searchPlaces(criteria.textQuery, key);
    return { state: 'ready', criteria, vendors } as const;
  } catch {
    return { state: 'unavailable', criteria } as const;
  }
}
