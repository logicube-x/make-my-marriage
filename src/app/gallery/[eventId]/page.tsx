import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { AlbumDetailView } from '@/modules/gallery/components/album-detail-view';
import { attachPhotoPreviews } from '@/modules/gallery/gallery.previews';
import { listAlbumPhotos, listAlbums, type PhotoActor } from '@/modules/gallery/photo.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Event Album — Make My Marriage' };

export default async function GalleryAlbumPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const meta = await readWorkspaceMeta(account);
  if (!meta) redirect('/onboarding');

  if (account.localOnly || !account.membership) {
    redirect('/gallery');
  }

  const { eventId } = await params;
  const actor: PhotoActor = { scope: 'TEAM', account };
  const [albumsRes, photosRes] = await Promise.all([
    listAlbums(actor),
    listAlbumPhotos(actor, eventId, { limit: 24 }),
  ]);

  if (!albumsRes.ok) redirect('/gallery');
  const album = albumsRes.data.albums.find((item) => item.id === eventId);
  if (!album) notFound();

  const initialPhotos = photosRes.ok ? await attachPhotoPreviews(actor, photosRes.data.items) : [];
  const initialNextCursor = photosRes.ok ? photosRes.data.nextCursor : null;

  return (
    <>
      <SessionSync />
      <AlbumDetailView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        showDayMode={account.membership.role === 'ADMIN'}
        album={album}
        allAlbums={albumsRes.data.albums}
        initialPhotos={initialPhotos}
        initialNextCursor={initialNextCursor}
        isExpired={albumsRes.data.isExpired}
        storageMode={albumsRes.data.storageMode}
      />
    </>
  );
}
