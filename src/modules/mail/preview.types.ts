import type { HouseholdEventOption } from '@/modules/households/household.types';

export const mailPurposes = ['INVITATION', 'REMINDER', 'UPDATE', 'THANKS'] as const;
export type MailPurpose = (typeof mailPurposes)[number];

export type DeliveryStatus = 'Pending' | 'Sending' | 'Sent' | 'Failed' | 'Needs review' | 'Skipped';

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
  purpose?: MailPurpose;
  eventIds?: string[];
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
  status: DeliveryStatus;
  sentAt?: string;
  campaignId: string;
};

export type CampaignSummary = {
  campaignId: string;
  provider: 'gmail' | 'resend';
  purpose: MailPurpose;
  eventIds?: string[];
  status?: DeliveryStatus;
  total: number;
  sent: number;
  pending: number;
  processing: number;
  failed: number;
  skipped: number;
  needsReview: boolean;
  needsReviewCount: number;
  batchCount: number;
  completedBatches: number;
  nextSequence: number | null;
  retryOfCampaignId?: string;
  createdAt: string;
  sentAt?: string;
};

export type CampaignRecipientRow = {
  householdId: string;
  name: string;
  email?: string;
  sequence: number;
  status: DeliveryStatus;
  sentAt?: string;
  errorReason?: string;
};

export type CampaignRecipientsPage = {
  items: CampaignRecipientRow[];
  total: number;
  nextOffset: number | null;
};
