import type { CampaignSummary, DeliveryStatus } from '@/modules/mail/preview.types';
import type { GalleryFailure, GalleryLinkMeta } from '@/modules/gallery/photo.types';

export type ThanksServiceResult<T> = { ok: true; data: T } | GalleryFailure;

export type ThanksHouseholdOption = {
  id: string;
  name: string;
  email?: string;
  eligible: boolean;
  issue?: string;
  alreadySent: boolean;
};

export type ThanksOverviewData = {
  weddingName: string;
  thankYouMessage: string;
  hasPublishedMessage: boolean;
  publishedAt: string | null;
  galleryEndAt: string | null;
  isExpired: boolean;
  expiringSoon: boolean;
  albumCount: number;
  approvedPhotoCount: number;
  senderConfigured: boolean;
  senderProvider: 'resend' | 'gmail' | null;
  households: ThanksHouseholdOption[];
  eligibleCount: number;
  flaggedCount: number;
  sentCount: number;
  links: GalleryLinkMeta[];
  campaigns: CampaignSummary[];
};

export type ThanksPreviewData = {
  campaignId: string;
  selectionDigest: string;
  weddingName: string;
  subject: string;
  message: string;
  galleryEndAt: string | null;
  albumNames: string[];
  approvedPhotoCount: number;
  eligibleCount: number;
  recipients: { id: string; name: string; email: string }[];
  excluded: { id: string; name: string; reason: string }[];
  expiresAt: string;
  allowUpload: boolean;
};

export type ThanksDispatchResult = {
  campaign: CampaignSummary;
  batchSent: number;
  batchFailed: number;
  batchSkipped: number;
  batchNeedsReview: number;
  galleryUrl?: string;
  galleryExpiresAt?: string;
};

export type ThanksRecipientRow = {
  householdId: string;
  name: string;
  email?: string;
  sequence: number;
  status: DeliveryStatus;
  sentAt?: string;
  errorReason?: string;
};
