import type { Details } from '@/modules/onboarding/onboarding.types';

export function weddingCountdown(
  { date, timeZone, undecided }: Pick<Details, 'date' | 'timeZone' | 'undecided'>,
  now: number,
) {
  if (undecided || !date) return 'Date to be confirmed';

  const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
  // Compare calendar labels on the same scale, even across 23- and 25-hour local days.
  const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  if (days < 0) return 'Celebration complete';
  if (days === 0) return 'Wedding today';
  return days;
}
