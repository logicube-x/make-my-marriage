export function validCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validLocalTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * Convert a local wedding date (YYYY-MM-DD) and time (HH:mm) in an IANA time zone
 * to a UTC Date instant. Uses a two-pass offset lookup so DST transitions resolve accurately.
 */
export function computeStartsAt(
  localDate: string | undefined,
  localTime: string | undefined,
  timeZone: string,
): Date | undefined {
  if (!localDate || !localTime) return undefined;
  if (!validCalendarDate(localDate) || !validLocalTime(localTime)) return undefined;

  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    timeZoneName: 'longOffset',
  });
  const wall = `${localDate}T${localTime}:00`;
  const rough = Date.parse(wall + 'Z');

  function resolveWithOffsetAt(instant: number) {
    const part = format.formatToParts(instant).find((item) => item.type === 'timeZoneName');
    const offset = part?.value.slice(3) || 'Z';
    return Date.parse(wall + offset);
  }

  const estimate = resolveWithOffsetAt(rough);
  const refined = resolveWithOffsetAt(estimate);
  return Number.isNaN(refined) ? undefined : new Date(refined);
}

export function localTodayInZone(timeZone: string, now: number = Date.now()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
}

export function isEventOnLocalDay(
  localDate: string | undefined,
  timeZone: string,
  now: number = Date.now(),
) {
  return Boolean(localDate && localDate === localTodayInZone(timeZone, now));
}

export function formatEventDate(localDate: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(localDate + 'T00:00:00Z'));
}

export function formatEventTime(localTime: string) {
  const [hoursText, minutesText] = localTime.split(':');
  const hours = Number(hoursText);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${minutesText} ${suffix}`;
}

export function shortZoneLabel(timeZone: string) {
  const labels: Record<string, string> = {
    'Asia/Kolkata': 'IST',
    'Asia/Dubai': 'GST',
    'Europe/London': 'GMT/BST',
    'America/New_York': 'ET',
    'America/Los_Angeles': 'PT',
    'Asia/Singapore': 'SGT',
    'Australia/Sydney': 'AET',
  };
  return labels[timeZone] ?? timeZone;
}
