import type { Details } from '@/modules/onboarding/onboarding.types';

// Resolve both midnights once per wedding date. Local days can be 23 or 25 hours.
export function weddingCountdown({
  date,
  timeZone,
  undecided,
}: Pick<Details, 'date' | 'timeZone' | 'undecided'>) {
  if (undecided || !date) return () => 'Date to be confirmed';

  const zone = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'longOffset' });
  function midnight(day: number) {
    const local = new Date(day).toISOString().slice(0, 10) + 'T00:00:00';
    function usingOffsetAt(instant: number) {
      const offset = zone.formatToParts(instant).find((part) => part.type === 'timeZoneName');
      return Date.parse(local + (offset?.value.slice(3) || 'Z'));
    }
    return usingOffsetAt(usingOffsetAt(day));
  }
  const day = Date.parse(date);
  const start = midnight(day);
  const end = midnight(day + 86_400_000);
  return (now: number) => {
    if (now >= end) return 'Celebration complete';
    if (now >= start) return 'Wedding today';
    const seconds = Math.ceil((start - now) / 1000);
    return {
      Days: Math.floor(seconds / 86400),
      Hours: Math.floor(seconds / 3600) % 24,
      Minutes: Math.floor(seconds / 60) % 60,
      Seconds: seconds % 60,
    };
  };
}
