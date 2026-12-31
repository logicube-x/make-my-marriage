'use server';
import { cookies } from 'next/headers';
import { guestSessionName, resolveGuestSession } from '@/server/auth/guest-session';
import { approvedInvitationPhoto } from '@/modules/gallery/photo.service';
import { validPhotoObjectId } from '@/modules/gallery/photo.schema';

import { currentAccount } from '@/server/auth/session';
import {
  loadDesigner,
  previewDesign,
  publishedCard,
  saveDesign,
} from '@/modules/invitation-design/design.service';

const unauthenticated = { ok: false, code: 'UNAUTHENTICATED' } as const;

export async function loadDesignerAction() {
  const account = await currentAccount();
  return account ? loadDesigner(account) : unauthenticated;
}

export async function saveDesignAction(rev: unknown, input: unknown, mode: unknown) {
  const account = await currentAccount();
  return account ? saveDesign(account, rev, input, mode) : unauthenticated;
}

export async function previewDesignAction(householdId: unknown, input: unknown) {
  const account = await currentAccount();
  return account ? previewDesign(account, householdId, input) : unauthenticated;
}

export async function guestCardAction() {
  const guest = await resolveGuestSession((await cookies()).get(guestSessionName)?.value);
  return guest ? publishedCard(guest) : null;
}

export async function designerPhotoAction(id: unknown) {
  const account = await currentAccount();
  if (!account?.membership || !validPhotoObjectId(id)) return null;
  return approvedInvitationPhoto({ scope: 'TEAM', account }, id);
}
