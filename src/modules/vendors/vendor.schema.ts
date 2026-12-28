export type VendorQuery = Record<string, string | string[] | undefined>;
export const fieldLimit = 100;

export function vendorCriteria(query: VendorQuery) {
  if (Object.keys(query).some((k) => k !== 'service' && k !== 'area')) return null;
  function clean(value: VendorQuery[string]) {
    if (typeof value !== 'string' || value.length > fieldLimit || /[\p{Cc}]/u.test(value))
      return '';
    return value.trim().replace(/\s+/gu, ' ');
  }
  const service = clean(query.service);
  const area = clean(query.area);
  if (!service || !area) return null;
  const textQuery = service + ' near ' + area;
  const maps = new URL('https://www.google.com/maps/search/');
  maps.searchParams.set('api', '1');
  maps.searchParams.set('query', textQuery);
  return { service, area, textQuery, maps: maps.href };
}
