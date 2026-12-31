import { validPhotoObjectId } from '@/modules/gallery/photo.schema';

export const templates = ['royal-rajwada', 'garden-bloom', 'modern-minimal'] as const;
export const fonts = ['serif', 'sans-serif'] as const;
export type Template = (typeof templates)[number];
export type Design = {
  template: Template;
  font: (typeof fonts)[number];
  background: string;
  text: string;
  accent: string;
  opening: string;
  message: string;
  closing: string;
  photoId: string | null;
};

const palettes = {
  'royal-rajwada': ['#551728', '#fff6df', '#ddb461'],
  'garden-bloom': ['#fffdf4', '#214836', '#749979'],
  'modern-minimal': ['#faf9f6', '#232320', '#786553'],
} as const;

export function defaultDesign(template: Template = 'royal-rajwada'): Design {
  const [background, text, accent] = palettes[template];
  return {
    template,
    font: template === 'modern-minimal' ? 'sans-serif' : 'serif',
    background,
    text,
    accent,
    opening: 'Together with our families',
    message: 'We invite you to celebrate our wedding with us.',
    closing: 'With love and gratitude',
    photoId: null,
  };
}

export const copyLimits = { opening: 100, message: 400, closing: 100 } as const;
export const colourPattern = /^#[a-fA-F0-9]{6}$/;

function luminance(hex: string) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

export function parseDesign(value: unknown): Design | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const d = value as Record<string, unknown>;
  const keys = Object.keys(defaultDesign());
  if (Object.keys(d).length !== keys.length || !keys.every((k) => Object.hasOwn(d, k))) return null;
  const template = templates.find((k) => k === d.template);
  const font = fonts.find((k) => k === d.font);
  const { background, text, accent, photoId } = d;
  if (!template || !font || (photoId !== null && !validPhotoObjectId(photoId))) return null;
  if (
    typeof background !== 'string' ||
    typeof text !== 'string' ||
    typeof accent !== 'string' ||
    ![background, text, accent].every((c) => colourPattern.test(c))
  )
    return null;
  const a = luminance(background),
    b = luminance(text);
  if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5) return null;
  function copy(key: keyof typeof copyLimits) {
    const v = d[key];
    return typeof v === 'string' &&
      v.length <= copyLimits[key] &&
      !/[\p{Cc}]/u.test(v.replaceAll('\n', ''))
      ? v.trim()
      : null;
  }
  const opening = copy('opening'),
    message = copy('message'),
    closing = copy('closing');
  if (opening === null || !message || closing === null) return null;
  return { template, font, background, text, accent, photoId, opening, message, closing };
}
