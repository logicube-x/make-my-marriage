import type { CardStyle, HouseholdEventOption } from '@/modules/households/household.types';
import { dateLabel, when } from '@/modules/mail/format';
import type { Design } from '@/modules/invitation-design/design.schema';

type CardSource = {
  couple: string;
  date: string | undefined;
  style: CardStyle;
  name: string | undefined;
  events: HouseholdEventOption[];
};

// Project only display fields. Private URLs, email addresses, IDs and replies stay off the card.
export function composeCard({ photoId, ...artwork }: Design, source: CardSource) {
  return {
    artwork,
    hasPhoto: photoId !== null,
    couple: source.couple,
    date: dateLabel(source.date),
    greeting: source.style === 'NAMED' && source.name ? 'Dear ' + source.name + ',' : '',
    functions: source.events.map((event) => ({ name: event.name, details: when(event) })),
  };
}
