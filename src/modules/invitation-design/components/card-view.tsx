'use client';
import { useEffect, useRef, useState } from 'react';
import { renderCards, downloadCards, type Card } from '../card-renderer';

export function CardView({
  card,
  photoUrl,
  exportable = false,
}: {
  card: Card;
  photoUrl: string | null;
  exportable?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof renderCards>> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      renderCards(card, photoUrl, exportable ? 3 : 2)
        .then((value) => {
          if (active) {
            setResult(value);
            setError('');
            setPage(0);
          }
        })
        .catch(() => {
          if (active) {
            setError('Unable to draw invitation.');
            setResult(null);
          }
        });
    }, 60);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [card, photoUrl, exportable]);
  useEffect(() => {
    const root = box.current;
    if (!root || !result) return;
    root.replaceChildren(...result.pages);
    return () => root.replaceChildren();
  }, [result]);
  async function download(format: 'PNG' | 'PDF') {
    if (!result) return;
    setBusy(true);
    try {
      await downloadCards(result.pages, format, page);
      setError('');
    } catch {
      setError('Export failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto w-full max-w-[520px] space-y-4">
      {exportable && result && (
        <div className="flex flex-wrap justify-center gap-2">
          {result.pages.length > 1 && (
            <select
              aria-label="PNG page"
              value={page}
              onChange={(e) => setPage(Number(e.target.value))}
            >
              {result.pages.map((_, i) => (
                <option key={i} value={i}>
                  PNG page {i + 1}
                </option>
              ))}
            </select>
          )}
          {(['PNG', 'PDF'] as const).map((f) => (
            <button
              key={f}
              disabled={busy || result.missing}
              className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 text-sm font-semibold text-primary disabled:opacity-50"
              onClick={() => download(f)}
            >
              Export {f}
            </button>
          ))}
        </div>
      )}
      {result?.missing && (
        <p role="status" className="text-sm">
          Photo unavailable. {exportable ? 'Replace or remove it to export.' : ''}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div
        className={result && !error ? 'sr-only' : 'space-y-2 text-center [overflow-wrap:anywhere]'}
      >
        <p>{card.artwork.opening}</p>
        <p>{card.couple}</p>
        <p>{card.greeting}</p>
        <p>{card.artwork.message}</p>
        <p>{card.date}</p>
        {card.functions.map((e, i) => (
          <p key={i}>
            {e.name} · {e.details}
          </p>
        ))}
        <p>{card.artwork.closing}</p>
      </div>
      <div ref={box} className="space-y-4" />
    </div>
  );
}
