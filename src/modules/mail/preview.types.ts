import type { HouseholdEventOption } from '@/modules/households/household.types';

export type InvitationRecipient = {
  id: string;
  name: string;
  email: string;
  inviteVersion: number;
  rev: number;
  greeting: string;
  functions: HouseholdEventOption[];
};

export type InvitationPreview = {
  campaignId: string;
  provider?: 'gmail' | 'resend' | null;
  eligibleCount: number;
  weddingName: string;
  weddingDate: string;
  timeZone: string;
  subject: string;
  message: string;
  recipients: InvitationRecipient[];
  excluded: { id: string; name: string; reason: string }[];
};

export type Delivery = {
  provider?: 'gmail' | 'resend';
  status: 'Pending' | 'Sending' | 'Sent' | 'Failed' | 'Needs review' | 'Skipped';
  sentAt?: string;
  campaignId: string;
};
