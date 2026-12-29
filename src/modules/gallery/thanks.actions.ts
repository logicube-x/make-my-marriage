'use server';

import { revalidatePath } from 'next/cache';
import {
  getThanksOverview,
  listThanksRecipients,
  previewThanksCampaign,
  publishThankYouMessage,
  retryFailedThanks,
  sendNextThanksBatch,
  sendThanksCampaign,
} from '@/modules/gallery/thanks.service';
import type {
  ThanksDispatchResult,
  ThanksOverviewData,
  ThanksPreviewData,
  ThanksRecipientRow,
  ThanksServiceResult,
} from '@/modules/gallery/thanks.types';
import { currentAccount } from '@/server/auth/session';

function appOrigin() {
  return (process.env.APP_ORIGIN?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
}

async function requireAccount() {
  const account = await currentAccount();
  if (!account) {
    return {
      ok: false as const,
      status: 401 as const,
      code: 'UNAUTHENTICATED',
      message: 'Sign in to continue.',
    };
  }
  return account;
}

export async function refreshThanksOverviewAction(): Promise<
  ThanksServiceResult<ThanksOverviewData>
> {
  const account = await requireAccount();
  if ('ok' in account) return account;
  return getThanksOverview(account);
}

export async function publishThankYouAction(
  message: string,
): Promise<ThanksServiceResult<{ message: string; publishedAt: string }>> {
  const account = await requireAccount();
  if ('ok' in account) return account;
  const result = await publishThankYouMessage(account, { message });
  if (result.ok) {
    revalidatePath('/gallery/thanks');
    revalidatePath('/gallery');
    revalidatePath('/website');
  }
  return result;
}

export async function previewThanksAction(input: {
  householdIds: string[];
  subject: string;
  message: string;
  expiresAt?: string;
  allowUpload?: boolean;
}): Promise<ThanksServiceResult<ThanksPreviewData>> {
  const account = await requireAccount();
  if ('ok' in account) return account;
  return previewThanksCampaign(account, {
    householdIds: input.householdIds,
    subject: input.subject,
    message: input.message,
    ...(input.expiresAt && { expiresAt: input.expiresAt }),
    ...(input.allowUpload !== undefined && { allowUpload: input.allowUpload }),
  });
}

export async function sendThanksCampaignAction(input: {
  campaignId: string;
  selectionDigest: string;
  householdIds: string[];
  subject: string;
  message: string;
  expiresAt: string;
  allowUpload?: boolean;
}): Promise<ThanksServiceResult<ThanksDispatchResult>> {
  const account = await requireAccount();
  if ('ok' in account) return account;
  const result = await sendThanksCampaign(account, input, appOrigin());
  if (result.ok) {
    revalidatePath('/gallery/thanks');
    revalidatePath('/gallery');
  }
  return result;
}

export async function sendNextThanksBatchAction(input: {
  campaignId: string;
  subject: string;
  message: string;
  galleryUrl: string;
}): Promise<ThanksServiceResult<ThanksDispatchResult>> {
  const account = await requireAccount();
  if ('ok' in account) return account;
  const result = await sendNextThanksBatch(account, input.campaignId, {
    subject: input.subject,
    message: input.message,
    galleryUrl: input.galleryUrl,
  });
  if (result.ok) revalidatePath('/gallery/thanks');
  return result;
}

export async function retryFailedThanksAction(input: {
  sourceCampaignId: string;
  subject: string;
  message: string;
  expiresAt: string;
  galleryUrl?: string;
  allowUpload?: boolean;
}): Promise<ThanksServiceResult<ThanksDispatchResult>> {
  const account = await requireAccount();
  if ('ok' in account) return account;
  const result = await retryFailedThanks(account, input.sourceCampaignId, appOrigin(), {
    subject: input.subject,
    message: input.message,
    expiresAt: input.expiresAt,
    ...(input.galleryUrl && { galleryUrl: input.galleryUrl }),
    ...(input.allowUpload !== undefined && { allowUpload: input.allowUpload }),
  });
  if (result.ok) revalidatePath('/gallery/thanks');
  return result;
}

export async function loadThanksRecipientsAction(
  campaignId: string,
): Promise<ThanksServiceResult<{ items: ThanksRecipientRow[] }>> {
  const account = await requireAccount();
  if ('ok' in account) return account;
  return listThanksRecipients(account, campaignId);
}
