'use client';

import { useRef, useState, useTransition } from 'react';
import { AvatarBadge } from '@/components/avatar-badge';
import { removeAvatarAction, uploadAvatarAction } from '@/modules/auth/avatar.actions';
import type { AvatarScope } from '@/modules/auth/avatar.service';

export function AvatarUploader({
  scope,
  title,
  description,
  fallback,
  initialUrl,
}: {
  scope: AvatarScope;
  title: string;
  description: string;
  fallback: string;
  initialUrl: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WebP image.');
      setNotice(null);
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be smaller than 4 MB.');
      setNotice(null);
      return;
    }

    setError(null);
    setNotice(null);
    const data = new FormData();
    data.set('photo', file);
    startTransition(async () => {
      const result = await uploadAvatarAction(scope, data);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setUrl(result.url);
      setNotice('Photo updated.');
    });
  }

  function handleRemove() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await removeAvatarAction(scope);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setUrl(null);
      setNotice('Photo removed.');
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-outline-variant bg-white p-4 sm:flex-row sm:items-center">
      <AvatarBadge src={url} alt={title} fallback={fallback} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="text-label-lg text-primary">{title}</p>
        <p className="text-body-sm text-on-surface-variant">{description}</p>
        {error && (
          <p role="alert" className="mt-1.5 text-body-sm text-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-1.5 text-body-sm text-primary-container">
            {notice}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={handleFileChange}
          aria-label={`Upload ${title.toLowerCase()}`}
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
          className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 text-label-md text-white hover:bg-primary disabled:opacity-60"
        >
          {pending ? 'Saving…' : url ? 'Change' : 'Upload photo'}
        </button>
        {url && (
          <button
            type="button"
            disabled={pending}
            onClick={handleRemove}
            className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-3 text-label-md text-on-surface-variant hover:bg-surface-container-low disabled:opacity-60"
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
