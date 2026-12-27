import type { HouseholdEventOption } from '@/modules/households/household.types';
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });
export function dateLabel(date?: string) {
  return date ? dateFormat.format(new Date(date + 'T00:00:00Z')) : 'Date to be confirmed';
}
export function when(event: HouseholdEventOption) {
  const time = event.localTime;
  const hour = Number(time?.slice(0, 2));
  return [
    dateLabel(event.localDate),
    time && (hour % 12 || 12) + time.slice(2, 5) + (hour < 12 ? ' AM' : ' PM'),
    event.venueName,
  ]
    .filter(Boolean)
    .join(' · ');
}
