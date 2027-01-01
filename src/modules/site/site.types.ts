export const siteTemplates = ['classic', 'minimal', 'royal'] as const;
export type SiteTemplateKey = (typeof siteTemplates)[number];

export const siteThemes = ['forest', 'marigold', 'ivory'] as const;
export type SiteThemeKey = (typeof siteThemes)[number];

export type SiteSnapshot = {
  templateKey: SiteTemplateKey;
  theme: SiteThemeKey;
  couple: {
    brideName?: string;
    groomName?: string;
  };
  intro?: string;
  thankYou?: string;
  heroKey?: string;
};

export type SiteHeroOption = {
  photoId: string;
  eventName: string;
  imageKey: string;
  thumbUrl: string;
};

export type SiteAdminData = {
  rev: number;
  slug: string | null;
  draft: SiteSnapshot | null;
  published: SiteSnapshot | null;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
  defaultCouple: {
    brideName?: string;
    groomName?: string;
  };
  weddingDate: string | null;
  draftHeroUrl?: string | null;
  publishedHeroUrl?: string | null;
};

export type GuestSiteData = {
  slug: string | null;
  published: SiteSnapshot;
  publishedAt: string;
  heroUrl?: string | null;
};

export type StreamLinkMeta = {
  id: string;
  kind: 'STREAM';
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  active: boolean;
};

export type StreamAdminData = {
  youtubeId: string | null;
  enabled: boolean;
  watchUrl: string | null;
  links: StreamLinkMeta[];
};

export type GuestStreamData =
  | {
      enabled: true;
      youtubeId: string;
      watchUrl: string;
      couple: { brideName?: string; groomName?: string };
      weddingDate?: string;
    }
  | {
      enabled: false;
      couple: { brideName?: string; groomName?: string };
      weddingDate?: string;
    };

export type SiteFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409 | 429;
  code: string;
  message: string;
  currentRev?: number;
  fields?: string[];
};

export type SiteServiceResult<T> = { ok: true; data: T } | SiteFailure;
