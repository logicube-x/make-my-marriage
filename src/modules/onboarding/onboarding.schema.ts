import {
  creators,
  traditions,
  zones,
  type Details,
  type Setup,
} from '@/modules/onboarding/onboarding.types';

// A saved date can pass while the family is still editing other details.
export function validWeddingDate(details: Details, previous: Details | undefined) {
  const { date, timeZone, undecided } = details;
  if (undecided || !date) return true;
  if (date === previous?.date && timeZone === previous.timeZone) return true;
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
  return date.length === 10 && date > today;
}

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function validName(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 100 && !/\p{Cc}/u.test(value);
}

export function setupSchema(input: unknown): Setup | null {
  const keys = ['creator', 'details', 'tradition'];
  if (!fields(input, keys) && !fields(input, [...keys, 'selection'])) return null;
  let selection: Setup['selection'];
  if (Object.hasOwn(input, 'selection')) {
    if (!input.tradition || !fields(input.selection, ['functions', 'checklist'])) return null;
    const { functions, checklist } = input.selection;
    if (!Array.isArray(functions) || functions.length > 50 || typeof checklist !== 'boolean')
      return null;
    const names: string[] = [];
    const seen = new Set<string>();
    for (const raw of functions) {
      if (!validName(raw)) return null;
      const name = raw.trim().replace(/\s+/g, ' ');
      if (!name || seen.has(name.toLowerCase())) return null;
      seen.add(name.toLowerCase());
      names.push(name);
    }
    selection = { functions: names, checklist };
  }
  const creator = creators.find((role) => role === input.creator);
  const tradition = traditions.find((choice) => choice === input.tradition);
  if (!creator || (!tradition && input.tradition !== null)) return null;
  if (!fields(input.details, ['bride', 'groom', 'timeZone', 'date', 'undecided'])) return null;
  const { bride, groom, timeZone, date, undecided } = input.details;
  if (
    !validName(bride) ||
    !validName(groom) ||
    typeof undecided !== 'boolean' ||
    typeof date !== 'string'
  )
    return null;

  const zone = zones.find(([id]) => id === timeZone);
  if (!zone) return null;
  if (!undecided && date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const instant = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== date)
      return null;
  }
  return {
    creator,
    ...(selection && { selection }),
    tradition: tradition ?? null,
    details: {
      bride: bride.trim(),
      groom: groom.trim(),
      timeZone: zone[0],
      date: undecided ? '' : date,
      undecided,
    },
  };
}
