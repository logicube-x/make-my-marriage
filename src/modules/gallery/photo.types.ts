export const photoStatuses = ['STAGED', 'PENDING', 'APPROVED', 'REJECTED', 'DELETING'] as const;
export type PhotoStatus = (typeof photoStatuses)[number];

export const photoMediaTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoMediaType = (typeof photoMediaTypes)[number];

export const photoViewModes = ['THUMBNAIL', 'DISPLAY', 'DOWNLOAD'] as const;
export type PhotoViewMode = (typeof photoViewModes)[number];

export const reviewDecisions = ['APPROVE', 'REJECT'] as const;
export type ReviewDecision = (typeof reviewDecisions)[number];

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PHOTO_PIXELS = 40_000_000; // 40 MP
export const MAX_PHOTO_DIMENSION = 10_000;
export const STAGED_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const REJECTED_PHOTO_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const GALLERY_EXPIRY_WARNING_DAYS = 30;
export const UPLOAD_URL_TTL_SECONDS = 5 * 60; // 5 minutes
export const READ_URL_TTL_SECONDS = 5 * 60; // 5 minutes

export type AlbumSummary = {
  id: string; // Always matches the wedding event ID.
  name: string;
  localDate?: string;
  approvedCount: number;
  pendingCount?: number; // Team only.
  coverPhotoId?: string;
};

export type AlbumListData = {
  albums: AlbumSummary[];
  galleryEndAt: string | null;
  isExpired: boolean;
  expiringSoon: boolean;
  storageMode: 's3' | 'mock' | 'unconfigured';
};

export type PhotoItem = {
  id: string;
  eventId: string;
  eventName?: string;
  status: PhotoStatus;
  mediaType?: PhotoMediaType;
  bytes?: number;
  width?: number;
  height?: number;
  uploaderKind: 'TEAM' | 'GUEST';
  createdAt: string;
  submittedAt?: string;
  reviewedAt?: string;
};

export type PhotoPage = {
  items: PhotoItem[];
  nextCursor: string | null;
};

export type PreparedUploadResult = {
  id: string;
  eventId: string;
  uploadId: string;
  status: PhotoStatus;
  putUrl: string;
  contentType: PhotoMediaType;
  expiresAt: string;
  reused: boolean;
};

export type PhotoSignedUrlResult = {
  id: string;
  view: PhotoViewMode;
  url: string;
  expiresAt: string;
};

export type GalleryLinkMeta = {
  id: string;
  eventId?: string;
  allowUpload: boolean;
  expiresAt: string;
  revokedAt?: string;
  active: boolean;
};

export type GalleryFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 503;
  code: string;
  message: string;
  currentStatus?: PhotoStatus;
  fields?: string[];
};

export type GalleryServiceResult<T> = { ok: true; data: T } | GalleryFailure;
