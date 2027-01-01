import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { PhotoModerationView } from '@/modules/gallery/components/photo-moderation-view';
import { attachPhotoPreviews } from '@/modules/gallery/gallery.previews';
import { validPhotoObjectId } from '@/modules/gallery/photo.schema';
import { listAlbums, listModerationPhotos, type PhotoActor } from '@/modules/gallery/photo.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Photo Moderation — Make My Marriage' };

const ALLOWED_STATUSES = new Set(['PENDING', 'APPROVED', 'REJECTED']);

export default async function GalleryModerationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const meta = await readWorkspaceMeta(account);
  if (!meta) redirect('/onboarding');

  if (account.localOnly || !account.membership) {
    redirect('/gallery');
  }

  const params = await searchParams;
  const rawStatus = typeof params.status === 'string' ? params.status.toUpperCase() : 'PENDING';
  const initialStatus = (ALLOWED_STATUSES.has(rawStatus) ? rawStatus : 'PENDING') as
    'PENDING' | 'APPROVED' | 'REJECTED';
  const rawEventId = typeof params.eventId === 'string' ? params.eventId : '';
  const initialEventId = validPhotoObjectId(rawEventId) ? rawEventId : '';

  const actor: PhotoActor = { scope: 'TEAM', account };
  const [albumsRes, moderationRes] = await Promise.all([
    listAlbums(actor),
    listModerationPhotos(actor, {
      status: initialStatus,
      ...(initialEventId && { eventId: initialEventId }),
      limit: 24,
    }),
  ]);

  const albums = albumsRes.ok ? albumsRes.data.albums : [];
  const initialPhotos = moderationRes.ok
    ? await attachPhotoPreviews(actor, moderationRes.data.items)
    : [];

  return (
    <>
      <SessionSync />
      <PhotoModerationView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        showDayMode={account.membership.role === 'ADMIN'}
        albums={albums}
        initialStatus={initialStatus}
        initialEventId={initialEventId}
        initialPhotos={initialPhotos}
      />
    </>
  );
}
