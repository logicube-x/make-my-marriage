import type { Tradition } from '@/modules/onboarding/onboarding.types';

export const weddingTemplates = {
  Hindu: {
    functions: [
      {
        name: 'Haldi',
        icon: 'local_florist',
        description: 'A joyful pre-wedding turmeric ceremony with family and friends.',
      },
      {
        name: 'Mehendi',
        icon: 'spa',
        description: 'A celebration of henna, music and togetherness.',
      },
      {
        name: 'Sangeet',
        icon: 'music_note',
        description: 'An evening of music, dance and family performances.',
      },
      {
        name: 'Baraat',
        icon: 'celebration',
        description: "The groom's wedding procession and arrival celebration.",
      },
      {
        name: 'Wedding Ceremony',
        icon: 'temple_hindu',
        description: 'Traditional wedding rituals and sacred vows.',
      },
      {
        name: 'Reception',
        icon: 'dining',
        description: 'A celebration with family, friends and loved ones.',
      },
    ],
    tasks: [
      { templateKey: 'venue', title: 'Book the wedding venue' },
      { templateKey: 'haldi-supplies', title: 'Arrange Haldi and Mehendi supplies' },
      { templateKey: 'mehendi-artist', title: 'Confirm the Mehendi artist' },
      { templateKey: 'sangeet', title: 'Coordinate Sangeet performances' },
      { templateKey: 'officiant', title: 'Confirm the wedding officiant' },
      { templateKey: 'baraat', title: 'Arrange Baraat transportation' },
      { templateKey: 'reception-catering', title: 'Finalise reception catering' },
    ],
  },
  Muslim: {
    functions: [
      {
        name: 'Mangni',
        icon: 'diamond',
        description: 'Engagement ceremony with close family and friends.',
      },
      {
        name: 'Mehendi',
        icon: 'spa',
        description: 'Henna ceremony and pre-wedding celebrations.',
      },
      {
        name: 'Nikah',
        icon: 'mosque',
        description: 'The wedding ceremony and marriage contract.',
      },
      {
        name: 'Rukhsat',
        icon: 'diversity_1',
        description: 'The traditional farewell ceremony.',
      },
      {
        name: 'Walima',
        icon: 'dining',
        description: 'A reception to celebrate the marriage.',
      },
    ],
    tasks: [
      { templateKey: 'mangni', title: 'Finalise guest list & family invitations for Mangni' },
      { templateKey: 'mehendi-decor', title: 'Book henna artists & floral decor for Mehendi' },
      { templateKey: 'nikah', title: 'Confirm Nikah officiant (Qazi) & ceremony timings' },
      { templateKey: 'walima', title: 'Coordinate catering menu & seating for Walima' },
    ],
  },
  Christian: {
    functions: [
      {
        name: 'Engagement',
        icon: 'diamond',
        description: "A gathering to celebrate the couple's commitment.",
      },
      {
        name: 'Bridal Shower',
        icon: 'redeem',
        description: 'A pre-wedding celebration with close friends and family.',
      },
      {
        name: 'Wedding Rehearsal',
        icon: 'event_note',
        description: 'A walkthrough of the wedding ceremony and arrangements.',
      },
      {
        name: 'Wedding Ceremony',
        icon: 'church',
        description: 'The exchange of vows and wedding rings.',
      },
      {
        name: 'Reception',
        icon: 'restaurant',
        description: 'A celebration with dinner, music and loved ones.',
      },
    ],
    tasks: [
      { templateKey: 'church', title: 'Confirm the ceremony venue and officiant' },
      { templateKey: 'invitations', title: 'Arrange wedding invitations' },
      { templateKey: 'shower', title: 'Organise the bridal shower' },
      { templateKey: 'rehearsal', title: 'Schedule the wedding rehearsal' },
      { templateKey: 'rings', title: 'Arrange wedding rings and floral decorations' },
      { templateKey: 'photography', title: 'Confirm photography and videography' },
      { templateKey: 'reception-catering', title: 'Finalise reception catering' },
    ],
  },
  Sikh: {
    functions: [
      {
        name: 'Roka',
        icon: 'handshake',
        description: "A gathering celebrating the families' commitment.",
      },
      {
        name: 'Mehendi',
        icon: 'spa',
        description: 'A traditional henna celebration with family and friends.',
      },
      {
        name: 'Maiyan',
        icon: 'auto_awesome',
        description: 'A pre-wedding gathering with traditional blessings and rituals.',
      },
      {
        name: 'Anand Karaj',
        icon: 'account_balance',
        description: 'The Sikh wedding ceremony at the Gurdwara.',
      },
      {
        name: 'Reception',
        icon: 'restaurant',
        description: 'A celebration with family, friends and loved ones.',
      },
    ],
    tasks: [
      { templateKey: 'gurdwara', title: 'Confirm Gurdwara availability' },
      { templateKey: 'anand-karaj', title: 'Coordinate Anand Karaj arrangements' },
      { templateKey: 'roka-maiyan', title: 'Organise Roka and Maiyan preparations' },
      { templateKey: 'mehendi-artist', title: 'Book the Mehendi artist' },
      { templateKey: 'langar', title: 'Coordinate Langar arrangements' },
      { templateKey: 'outfits', title: 'Arrange wedding outfits and transportation' },
      { templateKey: 'reception-venue', title: 'Finalise reception venue and catering' },
    ],
  },
  Jain: {
    functions: [
      {
        name: 'Lagna Lekhan',
        icon: 'history_edu',
        description: 'A traditional ceremony marking the wedding arrangements.',
      },
      {
        name: 'Mehendi',
        icon: 'spa',
        description: 'A henna celebration with close family and friends.',
      },
      {
        name: 'Sangeet',
        icon: 'music_note',
        description: 'An evening of music, dance and family celebrations.',
      },
      {
        name: 'Wedding Vidhi',
        icon: 'auto_awesome',
        description: 'Traditional Jain wedding rituals and blessings.',
      },
      {
        name: 'Reception',
        icon: 'restaurant',
        description: 'A gathering to celebrate the newly married couple.',
      },
    ],
    tasks: [
      { templateKey: 'ceremony', title: 'Confirm wedding ceremony arrangements' },
      { templateKey: 'lagna-lekhan', title: 'Coordinate Lagna Lekhan preparations' },
      { templateKey: 'mehendi-artist', title: 'Book the Mehendi artist' },
      { templateKey: 'sangeet', title: 'Organise Sangeet performances' },
      { templateKey: 'vidhi', title: 'Confirm wedding ritual requirements' },
      {
        templateKey: 'jain-catering',
        title: 'Arrange Jain catering according to family preferences',
      },
      { templateKey: 'reception-venue', title: 'Finalise reception arrangements' },
    ],
  },
} as const satisfies Record<
  Tradition,
  {
    functions: readonly { name: string; icon: string; description: string }[];
    tasks: readonly { templateKey: string; title: string }[];
  }
>;

export type SuggestionDraft = {
  omitted: string[];
  custom: string[];
  checklist: boolean;
  input: string | null;
};

export const defaultSuggestions: SuggestionDraft = {
  omitted: [],
  custom: [],
  checklist: true,
  input: null,
};

export function selectedFunctions(tradition: Tradition, draft: SuggestionDraft) {
  const template = weddingTemplates[tradition];
  return [...template.functions.map(({ name }) => name), ...draft.custom].filter(
    (name) => !draft.omitted.includes(name),
  );
}
