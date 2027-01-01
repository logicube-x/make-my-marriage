'use client';

import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { safeFileSlug, whatsAppShareUrl } from '@/lib/share';

/**
 * Reusable share actions for private invite, gallery, and live stream links.
 * QR codes render 100% client-side so private `#token=...` URLs never leave the browser.
 */
export function ShareLinkActions({
  url,
  whatsAppMessage,
  qrTitle,
  qrSubtitle,
  filenamePrefix = 'wedding-link',
  showCopy = true,
  defaultShowQr = false,
}: {
  url: string;
  whatsAppMessage: string;
  qrTitle: string;
  qrSubtitle: string;
  filenamePrefix?: string;
  showCopy?: boolean;
  defaultShowQr?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(defaultShowQr);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!showQr || !url) return;
    setQrError('');
    QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: { dark: '#183f34', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrError('Could not generate QR code for this link.');
      });
    return () => {
      active = false;
    };
  }, [showQr, url]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleDownloadQrCard() {
    if (!qrDataUrl || downloading) return;
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 960;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Warm ivory printable card background
      ctx.fillStyle = '#faf9f5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Forest-green double border frame
      ctx.strokeStyle = '#183f34';
      ctx.lineWidth = 6;
      ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);
      ctx.strokeStyle = '#ccd8d3';
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

      // Eyebrow & title
      ctx.fillStyle = '#5a6b65';
      ctx.font = '600 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCAN WITH YOUR PHONE CAMERA', canvas.width / 2, 128);

      ctx.fillStyle = '#183f34';
      ctx.font = '44px Georgia, serif';
      ctx.fillText(qrTitle.slice(0, 32), canvas.width / 2, 198);

      // QR container card
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(140, 250, 440, 440);
      ctx.strokeStyle = '#ccd8d3';
      ctx.lineWidth = 2;
      ctx.strokeRect(140, 250, 440, 440);

      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = qrDataUrl;
      });
      ctx.drawImage(qrImg, 170, 280, 380, 380);

      // Subtitle & brand footer
      ctx.fillStyle = '#334c44';
      ctx.font = '24px sans-serif';
      const words = qrSubtitle.split(/\s+/);
      let line = '';
      let y = 758;
      for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;
        if (testLine.length > 38 && line) {
          ctx.fillText(line, canvas.width / 2, y);
          line = word;
          y += 34;
        } else {
          line = testLine;
        }
      }
      if (line) ctx.fillText(line, canvas.width / 2, y);

      ctx.fillStyle = '#5a6b65';
      ctx.font = '600 16px sans-serif';
      ctx.fillText('Make My Marriage · Private guest link', canvas.width / 2, 886);

      const anchor = document.createElement('a');
      anchor.href = canvas.toDataURL('image/png');
      anchor.download = `${safeFileSlug(filenamePrefix)}-qr.png`;
      anchor.click();
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {showCopy && (
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
          >
            {copied ? 'Copied!' : 'Copy link'}
          </button>
        )}
        <a
          href={whatsAppShareUrl(whatsAppMessage, url)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#25D366]/50 bg-[#25D366]/10 px-4 py-2 text-label-lg text-[#136532] hover:bg-[#25D366]/20"
        >
          <span aria-hidden="true" className="symbol text-[18px]">
            chat
          </span>
          WhatsApp
        </a>
        <button
          type="button"
          aria-expanded={showQr}
          onClick={() => setShowQr((open) => !open)}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low"
        >
          <span aria-hidden="true" className="symbol text-[18px]">
            qr_code_2
          </span>
          {showQr ? 'Hide QR' : 'QR code'}
        </button>
      </div>

      {showQr && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-outline-variant bg-surface p-4 text-center">
          {qrError ? (
            <p role="alert" className="text-body-sm text-error">
              {qrError}
            </p>
          ) : qrDataUrl ? (
            <>
              <div className="rounded-xl border border-outline-variant bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`${qrTitle} QR code`}
                  className="size-44 object-contain"
                />
              </div>
              <p className="max-w-xs text-body-sm text-on-surface-variant">{qrSubtitle}</p>
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownloadQrCard()}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-50"
              >
                {downloading ? 'Preparing card…' : 'Download printable QR card'}
              </button>
            </>
          ) : (
            <p className="text-body-sm text-on-surface-variant">Generating QR code…</p>
          )}
        </div>
      )}
    </div>
  );
}
