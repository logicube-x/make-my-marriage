'use client';
import { useState } from 'react';
import Image from 'next/image';
import {
  loadTeamAlbumsAction,
  loadAlbumPhotosWithPreviewsAction,
  type PhotoWithPreview,
} from '@/modules/gallery/gallery.actions';
import type { AlbumSummary } from '@/modules/gallery/photo.types';
import { designerPhotoAction } from '../design.actions';

export function PhotoPicker({
  selected,
  choose,
}: {
  selected: boolean;
  choose: (id: string | null, url: string | null) => void;
}) {
  const [albums, setAlbums] = useState<AlbumSummary[] | null>(null);
  const [photos, setPhotos] = useState<PhotoWithPreview[]>([]);
  const [album, setAlbum] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await task();
    } catch {
      setMessage('Could not load this photo library. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function open() {
    const response = await loadTeamAlbumsAction();
    if (!response.ok) throw new Error();
    const available = response.data.albums.filter((a) => a.approvedCount > 0);
    if (!available.length || response.data.isExpired) {
      setMessage('No approved photos available.');
      return;
    }
    setAlbums(available);
  }
  async function load(id: string, next: string | null) {
    setAlbum(id);
    if (!next) {
      setPhotos([]);
      setCursor(null);
    }
    if (!id) return;
    const response = await loadAlbumPhotosWithPreviewsAction(id, next, 12);
    if (!response.ok) throw new Error();
    setPhotos((prev) => (next ? [...prev, ...response.data.items] : response.data.items));
    setCursor(response.data.nextCursor);
    if (!response.data.items.length) setMessage('No approved photos available.');
  }
  async function pick(id: string) {
    const url = await designerPhotoAction(id);
    if (!url) {
      setMessage('Photo unavailable. Choose another photo.');
      return;
    }
    choose(id, url);
    setAlbums(null);
    setPhotos([]);
    setAlbum('');
    setCursor(null);
  }
  return (
    <fieldset disabled={busy} className="space-y-3 text-sm">
      <button
        className="min-h-12 w-full cursor-pointer rounded-xl border border-dashed border-outline-variant px-3 text-primary"
        onClick={() => (albums ? setAlbums(null) : run(open))}
      >
        {albums
          ? 'Close gallery'
          : selected
            ? 'Replace photo'
            : 'Choose from approved wedding gallery'}
      </button>
      {selected && (
        <button className="cursor-pointer underline" onClick={() => choose(null, null)}>
          Remove photo
        </button>
      )}
      {busy && <p role="status">Loading…</p>}
      {message && <p role="status">{message}</p>}
      {albums && (
        <>
          <select
            aria-label="Gallery album"
            value={album}
            className="w-full rounded-lg border border-outline-variant p-2"
            onChange={(e) => run(() => load(e.target.value, null))}
          >
            <option value="">Choose album</option>
            {albums.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p, i) => (
              <button
                className="cursor-pointer"
                key={p.id}
                aria-label={'Choose photo ' + (i + 1)}
                onClick={() => run(() => pick(p.id))}
              >
                {p.thumbUrl ? (
                  <Image
                    unoptimized
                    alt=""
                    width={112}
                    height={112}
                    className="aspect-square rounded-lg object-cover"
                    src={p.thumbUrl}
                  />
                ) : (
                  'Photo ' + (i + 1)
                )}
              </button>
            ))}
          </div>
          {cursor && <button onClick={() => run(() => load(album, cursor))}>More photos</button>}
        </>
      )}
    </fieldset>
  );
}
