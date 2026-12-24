const rupeeInputPattern = /^\d+(?:\.\d{1,2})?$/;

/**
 * Parse a decimal INR string (e.g. "8500", "8500.5", "8500.50") into positive integer paise
 * using string arithmetic to avoid IEEE-754 rounding issues.
 */
export function parseInrToPaise(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!rupeeInputPattern.test(cleaned)) return null;
  const [rupeesPart, paisePart = ''] = cleaned.split('.');
  const rupees = Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, '0'));
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) return null;
  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total) || total < 1) return null;
  return total;
}

export function formatPaiseForInput(amountPaise: number): string {
  const rupees = Math.floor(amountPaise / 100);
  const paise = amountPaise % 100;
  if (paise === 0) return String(rupees);
  return `${rupees}.${String(paise).padStart(2, '0')}`;
}

export function formatPaiseInr(amountPaise: number): string {
  const hasPaise = amountPaise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(amountPaise / 100);
}

export function formatPaidDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(new Date(iso));
}

export function localDateInputValue(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date(iso));
}
