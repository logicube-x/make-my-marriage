/**
 * Build a WhatsApp click-to-chat share link (`https://wa.me/?text=...`)
 * without exposing the link to any custom server endpoint.
 */
export function whatsAppShareUrl(message: string, url: string): string {
  const combined = `${message.trim()}\n\n${url.trim()}`.trim();
  return `https://wa.me/?text=${encodeURIComponent(combined)}`;
}

export function safeFileSlug(label: string, fallback = 'make-my-marriage'): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || fallback;
}
