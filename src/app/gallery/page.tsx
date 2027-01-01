import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { GalleryDashboardView } from '@/modules/gallery/components/gallery-dashboard-view';
import { GuestGalleryView } from '@/modules/gallery/components/guest-gallery-view';
import { attachAlbumCovers } from '@/modules/gallery/gallery.previews';
import { listAlbums, listGalleryLinks, type PhotoActor } from '@/modules/gallery/photo.service';
import type { AlbumListData, GalleryLinkMeta } from '@/modules/gallery/photo.types';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';
import { photoStorageMode } from '@/server/integrations/r2/storage';

export const metadata: Metadata = { title: 'Photo Gallery — Make My Marriage' };

export default async function GalleryPage() {
  const account = await currentAccount();
  if (!account) {
    // Public guest gallery links open /gallery#token=...; zero team data is queried here.
    return <GuestGalleryView />;
  }

  const meta = await readWorkspaceMeta(account);
  if (!meta) redirect('/onboarding');

  const actor: PhotoActor = { scope: 'TEAM', account };
  const [albumsResult, linksResult] = account.localOnly
    ? [null, null]
    : await Promise.all([listAlbums(actor), listGalleryLinks(account)]);

  const initialData: AlbumListData =
    albumsResult && albumsResult.ok
      ? albumsResult.data
      : {
          albums: [],
          galleryEndAt: null,
          isExpired: false,
          expiringSoon: false,
          storageMode: photoStorageMode(),
        };

  const initialLinks: GalleryLinkMeta[] =
    linksResult && linksResult.ok ? linksResult.data.items : [];

  const initialCovers =
    albumsResult && albumsResult.ok ? await attachAlbumCovers(actor, albumsResult.data.albums) : {};

  return (
    <>
      <SessionSync />
      <GalleryDashboardView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        showDayMode={account.membership?.role === 'ADMIN'}
        initialData={initialData}
        initialLinks={initialLinks}
        initialCovers={initialCovers}
        localOnly={account.localOnly}
      />
    </>
  );
}
