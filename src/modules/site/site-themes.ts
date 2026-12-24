import type { SiteTemplateKey, SiteThemeKey } from '@/modules/site/site.types';

export const siteTemplateMeta: Record<
  SiteTemplateKey,
  { label: string; description: string; alignClass: string }
> = {
  classic: {
    label: 'Classic',
    description: 'Centered editorial invitation',
    alignClass: 'text-center',
  },
  minimal: {
    label: 'Minimal',
    description: 'Clean left-aligned typography',
    alignClass: 'text-left',
  },
  royal: {
    label: 'Royal',
    description: 'Framed ceremonial elegance',
    alignClass: 'text-center',
  },
};

export const siteThemeMeta: Record<
  SiteThemeKey,
  {
    label: string;
    swatchClass: string;
    headerClass: string;
    eyebrowClass: string;
    subtextClass: string;
    accentPillClass: string;
    frameClass: string;
  }
> = {
  forest: {
    label: 'Forest',
    swatchClass: 'bg-primary-container',
    headerClass: 'bg-primary-container text-white',
    eyebrowClass: 'text-primary-fixed-dim',
    subtextClass: 'text-primary-fixed/90',
    accentPillClass: 'bg-secondary-container text-primary',
    frameClass: 'border-primary-container/25',
  },
  marigold: {
    label: 'Marigold',
    swatchClass: 'bg-[#8d5a12]',
    headerClass: 'bg-[#4a350c] text-[#fff8ee]',
    eyebrowClass: 'text-[#e3c28c]',
    subtextClass: 'text-[#ffdeab]',
    accentPillClass: 'bg-[#ffdeab] text-[#271900]',
    frameClass: 'border-[#bd9e6b]/50',
  },
  ivory: {
    label: 'Ivory',
    swatchClass: 'bg-[#f4f4f0] border border-outline-variant',
    headerClass: 'bg-white text-primary border border-outline-variant',
    eyebrowClass: 'text-primary-container',
    subtextClass: 'text-on-surface-variant',
    accentPillClass: 'bg-surface-container-low text-primary',
    frameClass: 'border-outline-variant',
  },
};
