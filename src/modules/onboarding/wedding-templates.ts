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
      {
        templateKey: 'haldi-supplies',
        title: 'Arrange Haldi and Mehendi supplies',
        functions: ['Haldi'],
      },
      {
        templateKey: 'mehendi-artist',
        title: 'Confirm the Mehendi artist',
        functions: ['Mehendi'],
      },
      { templateKey: 'sangeet', title: 'Coordinate Sangeet performances', functions: ['Sangeet'] },
      {
        templateKey: 'officiant',
        title: 'Confirm the wedding officiant',
        functions: ['Wedding Ceremony'],
      },
      { templateKey: 'baraat', title: 'Arrange Baraat transportation', functions: ['Baraat'] },
      {
        templateKey: 'reception-catering',
        title: 'Finalise reception catering',
        functions: ['Reception'],
      },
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
      {
        templateKey: 'mangni',
        title: 'Finalise guest list & family invitations for Mangni',
        functions: ['Mangni'],
      },
      {
        templateKey: 'mehendi-decor',
        title: 'Book henna artists & floral decor for Mehendi',
        functions: ['Mehendi'],
      },
      {
        templateKey: 'nikah',
        title: 'Confirm Nikah officiant (Qazi) & ceremony timings',
        functions: ['Nikah'],
      },
      {
        templateKey: 'walima',
        title: 'Coordinate catering menu & seating for Walima',
        functions: ['Walima'],
      },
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
      {
        templateKey: 'church',
        title: 'Confirm the ceremony venue and officiant',
        functions: ['Wedding Ceremony'],
      },
      { templateKey: 'invitations', title: 'Arrange wedding invitations' },
      {
        templateKey: 'shower',
        title: 'Organise the bridal shower',
        functions: ['Bridal Shower'],
      },
      {
        templateKey: 'rehearsal',
        title: 'Schedule the wedding rehearsal',
        functions: ['Wedding Rehearsal'],
      },
      {
        templateKey: 'rings',
        title: 'Arrange wedding rings and floral decorations',
        functions: ['Wedding Ceremony'],
      },
      { templateKey: 'photography', title: 'Confirm photography and videography' },
      {
        templateKey: 'reception-catering',
        title: 'Finalise reception catering',
        functions: ['Reception'],
      },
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
      {
        templateKey: 'gurdwara',
        title: 'Confirm Gurdwara availability',
        functions: ['Anand Karaj'],
      },
      {
        templateKey: 'anand-karaj',
        title: 'Coordinate Anand Karaj arrangements',
        functions: ['Anand Karaj'],
      },
      {
        templateKey: 'roka-maiyan',
        title: 'Organise Roka and Maiyan preparations',
        functions: ['Roka', 'Maiyan'],
      },
      { templateKey: 'mehendi-artist', title: 'Book the Mehendi artist', functions: ['Mehendi'] },
      {
        templateKey: 'langar',
        title: 'Coordinate Langar arrangements',
        functions: ['Anand Karaj'],
      },
      { templateKey: 'outfits', title: 'Arrange wedding outfits and transportation' },
      {
        templateKey: 'reception-venue',
        title: 'Finalise reception venue and catering',
        functions: ['Reception'],
      },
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
      {
        templateKey: 'ceremony',
        title: 'Confirm wedding ceremony arrangements',
        functions: ['Wedding Vidhi'],
      },
      {
        templateKey: 'lagna-lekhan',
        title: 'Coordinate Lagna Lekhan preparations',
        functions: ['Lagna Lekhan'],
      },
      { templateKey: 'mehendi-artist', title: 'Book the Mehendi artist', functions: ['Mehendi'] },
      { templateKey: 'sangeet', title: 'Organise Sangeet performances', functions: ['Sangeet'] },
      {
        templateKey: 'vidhi',
        title: 'Confirm wedding ritual requirements',
        functions: ['Wedding Vidhi'],
      },
      {
        templateKey: 'jain-catering',
        title: 'Arrange Jain catering according to family preferences',
      },
      {
        templateKey: 'reception-venue',
        title: 'Finalise reception arrangements',
        functions: ['Reception'],
      },
    ],
  },
} as const satisfies Record<
  Tradition,
  {
    functions: readonly { name: string; icon: string; description: string }[];
    tasks: readonly {
      templateKey: string;
      title: string;
      functions?: readonly string[];
    }[];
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
