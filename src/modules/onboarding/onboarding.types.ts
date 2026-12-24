export const zones = [
  ['Asia/Kolkata', 'IST, UTC+05:30'],
  ['Asia/Dubai', 'GST, UTC+04:00'],
  ['Europe/London', 'GMT/BST'],
  ['America/New_York', 'EST/EDT'],
  ['America/Los_Angeles', 'PST/PDT'],
  ['Asia/Singapore', 'SGT, UTC+08:00'],
  ['Australia/Sydney', 'AEST/AEDT'],
] as const;

export const creators = ['BRIDE', 'GROOM', 'RELATIVE'] as const;
export const traditions = ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Jain'] as const;
export type PlanningRole = (typeof creators)[number];
export type Tradition = (typeof traditions)[number];

export type Details = {
  bride: string;
  groom: string;
  date: string;
  undecided: boolean;
  timeZone: (typeof zones)[number][0];
};
export const emptyDetails: Details = {
  bride: '',
  groom: '',
  date: '',
  undecided: false,
  timeZone: 'Asia/Kolkata',
};

export type Selection = { functions: string[]; checklist: boolean };
export type SavedWork = {
  functions: string[];
  tasks: { title: string; dueOn?: string }[];
};

export type Setup = {
  selection?: Selection;
  creator: PlanningRole;
  details: Details;
  tradition: Tradition | null;
};
export type SavedSetup = Setup & { rev: number; work?: SavedWork };
export type SaveResult = { saved: SavedSetup } | { error: string };
export type SaveAction = (input: Setup, rev: number | null) => Promise<SaveResult>;
