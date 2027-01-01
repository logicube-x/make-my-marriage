'use server';

import { revalidatePath } from 'next/cache';
import {
  removeAvatarFile,
  saveAvatarFile,
  type AvatarResult,
  type AvatarScope,
} from '@/modules/auth/avatar.service';
import { currentAccount } from '@/server/auth/session';

export async function uploadAvatarAction(
  scope: AvatarScope,
  formData: FormData,
): Promise<AvatarResult> {
  const account = await currentAccount();
  if (!account) {
    return { ok: false, message: 'Please sign in again to update your photo.' };
  }
  const file = formData.get('photo');
  if (!(file instanceof File)) {
    return { ok: false, message: 'Choose a photo to upload.' };
  }

  if (scope === 'wedding') {
    if (!account.membership || account.localOnly) {
      return { ok: false, message: 'Finish wedding setup before adding a wedding photo.' };
    }
    const result = await saveAvatarFile('wedding', account.membership.weddingId, file);
    if (result.ok) revalidatePath('/', 'layout');
    return result;
  }

  const result = await saveAvatarFile('user', account.user.id, file);
  if (result.ok) revalidatePath('/', 'layout');
  return result;
}

export async function removeAvatarAction(scope: AvatarScope): Promise<AvatarResult> {
  const account = await currentAccount();
  if (!account) {
    return { ok: false, message: 'Please sign in again.' };
  }

  if (scope === 'wedding') {
    if (!account.membership || account.localOnly) {
      return { ok: false, message: 'Finish wedding setup first.' };
    }
    const result = await removeAvatarFile('wedding', account.membership.weddingId);
    if (result.ok) revalidatePath('/', 'layout');
    return result;
  }

  const result = await removeAvatarFile('user', account.user.id);
  if (result.ok) revalidatePath('/', 'layout');
  return result;
}
