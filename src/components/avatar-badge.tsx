'use client';

import Link from 'next/link';
import { useState } from 'react';

interface AvatarBadgeProps {
  src?: string | null | undefined;
  alt: string;
  fallback: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  href?: string | undefined;
  title?: string | undefined;
  className?: string | undefined;
}

const SIZE_CLASSES = {
  sm: 'size-9 text-label-lg',
  md: 'size-10 font-display text-[22px]',
  lg: 'size-14 font-display text-[26px]',
  xl: 'size-20 font-display text-[32px]',
} as const;

export function AvatarBadge({
  src,
  alt,
  fallback,
  size = 'md',
  href,
  title,
  className = '',
}: AvatarBadgeProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src && src !== failedSrc);
  const base = `relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-secondary-container text-primary ring-1 ring-outline-variant/60 ${SIZE_CLASSES[size]} ${className}`;

  const content = showImage ? (
    // Signed private URLs rotate periodically, so render directly with native img.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src!}
      alt={alt}
      onError={() => setFailedSrc(src ?? null)}
      className="size-full object-cover"
    />
  ) : (
    <span>{fallback}</span>
  );

  if (href) {
    return (
      <Link
        href={href}
        title={title ?? 'Change photo'}
        aria-label={title ?? alt}
        className={`${base} transition hover:ring-primary/50 focus-visible:outline-2 focus-visible:outline-secondary`}
      >
        {content}
      </Link>
    );
  }

  return <span className={base}>{content}</span>;
}
