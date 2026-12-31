import type { composeCard } from './design.card';

export type Card = ReturnType<typeof composeCard>;
type Context = CanvasRenderingContext2D;
type Row = { font: string; line: string; height: number; photo?: boolean };
const width = 520,
  height = 650;

function frame(c: Context, d: Card['artwork']) {
  c.fillStyle = d.background;
  c.fillRect(0, 0, width, height);
  c.strokeStyle = c.fillStyle = d.accent;
  c.lineWidth = 1;
  c.strokeRect(17, 17, 486, 616);
  if (d.template === 'royal-rajwada') {
    const arch = new Path2D(
      'M30 620 V136 Q30 96 66 96 Q66 62 119 62 C193 62 214 51 260 27 C306 51 327 62 401 62 Q454 62 454 96 Q490 96 490 136 V620 Z',
    );
    c.stroke(arch);
    c.save();
    c.translate(5, 7);
    c.scale(0.981, 0.98);
    c.globalAlpha = 0.45;
    c.stroke(arch);
    c.restore();
  }
  for (const x of [1, -1])
    for (const y of [1, -1]) {
      c.save();
      c.translate(x === 1 ? 0 : width, y === 1 ? 0 : height);
      c.scale(x, y);
      if (d.template === 'garden-bloom') {
        c.stroke(new Path2D('M10 154 Q54 54 151 10 M24 117 Q20 63 71 21'));
        for (let i = 0; i < 10; i++) {
          c.save();
          c.translate(14 + i * 9, 143 - i * 18 + i * i * 0.55);
          c.rotate(i * 0.09 + (i % 2 ? -0.85 : 0.86));
          c.globalAlpha = 0.55 + 0.35 * (i % 2);
          c.fill(new Path2D('M0 0 Q-15 -20 0 -38 Q12 -18 0 0'));
          c.restore();
        }
      } else if (d.template === 'royal-rajwada') {
        c.translate(41, 40);
        for (let i = 0; i < 8; i++) {
          c.rotate(Math.PI / 4);
          c.stroke(new Path2D('M0 0 Q-8 -12 0 -18 Q8 -12 0 0'));
        }
      } else {
        c.fillRect(17, 17, 48, 3);
        c.fillRect(17, 17, 3, 48);
      }
      c.restore();
    }
  c.save();
  c.translate(260, 76);
  if (d.template === 'modern-minimal') c.fillRect(-21, 0, 42, 1);
  else
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.fill(new Path2D('M0 0 L-3 -3 L0 -14 L3 -3 Z'));
    }
  c.restore();
}

function wrap(c: Context, text: string) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (!paragraph.trim()) continue;
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (c.measureText(next).width <= 396) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const { segment } of new Intl.Segmenter().segment(word)) {
        if (line && c.measureText(line + segment).width > 396) {
          lines.push(line);
          line = '';
        }
        line += segment;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function renderCards(card: Card, photoUrl: string | null, scale: 2 | 3) {
  const body = getComputedStyle(document.body);
  const sans = body.fontFamily;
  const display =
    card.artwork.font === 'serif' ? body.getPropertyValue('--instrument-serif') || 'serif' : sans;
  await Promise.all([
    document.fonts.load('400 54px ' + display),
    document.fonts.load('400 18px ' + sans),
  ]);
  let image: HTMLImageElement | null = null;
  if (photoUrl) {
    image = new Image();
    image.src = photoUrl;
    await image.decode().catch(() => {
      image = null;
    });
  }
  const scratch = document.createElement('canvas').getContext('2d')!;
  const pages: Row[][] = [[]];
  const room = 490;
  let used = 0;
  function block(text: string, size = 18, font = sans, gap = 12, photo = false) {
    if (!text && !photo) return;
    scratch.font = '400 ' + size + 'px ' + font;
    const rows = photo ? [''] : wrap(scratch, text);
    const h = photo ? 96 : Math.ceil(size * 1.28);
    if (used && used + h * rows.length + gap > room) {
      pages.push([]);
      used = 0;
    }
    for (const line of rows) {
      if (used + h > room) {
        pages.push([]);
        used = 0;
      }
      pages.at(-1)!.push({ line, font: scratch.font, height: h, photo });
      used += h;
    }
    pages.at(-1)!.push({ line: '', font: scratch.font, height: gap });
    used += gap;
  }
  const a = card.artwork;
  block(a.opening);
  if (image) block('', 18, sans, 12, true);
  block(card.couple, card.couple.length > 34 ? 34 : a.font === 'serif' ? 58 : 42, display);
  block(card.greeting, 20);
  block(a.message, 18, sans, 18);
  block(card.date, 22, display, 16);
  for (const event of card.functions) block(event.name + ' · ' + event.details, 17, sans, 10);
  block(a.closing, 22, display);
  return {
    missing: card.hasPhoto && !image,
    pages: pages.map((rows, index) => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const c = canvas.getContext('2d')!;
      c.scale(scale, scale);
      frame(c, a);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = a.text;
      const contentHeight = rows.reduce((sum, r) => sum + r.height, 0);
      let top = 100 + Math.max(0, (room - contentHeight) / 2);
      for (const row of rows) {
        c.font = row.font;
        if (row.photo && image) {
          const s = Math.min(image.width, image.height);
          c.save();
          c.beginPath();
          c.arc(260, top + 48, 46, 0, Math.PI * 2);
          c.clip();
          c.drawImage(
            image,
            (image.width - s) / 2,
            (image.height - s) / 2,
            s,
            s,
            214,
            top + 2,
            92,
            92,
          );
          c.restore();
          c.beginPath();
          c.arc(260, top + 48, 48, 0, Math.PI * 2);
          c.stroke();
        } else c.fillText(row.line, 260, top + row.height / 2, 398);
        top += row.height;
      }
      if (pages.length > 1) {
        c.font = '14px ' + sans;
        c.fillText(index + 1 + ' / ' + pages.length, 260, 602);
      }
      canvas.className = 'block w-full rounded-xl shadow-md';
      canvas.setAttribute('aria-hidden', 'true');
      return canvas;
    }),
  };
}

export async function downloadCards(
  canvases: HTMLCanvasElement[],
  format: 'PNG' | 'PDF',
  index: number,
) {
  const link = document.createElement('a');
  let blob: Blob;
  if (format === 'PNG') {
    const selected = canvases[index];
    if (!selected) throw new Error('Missing page');
    blob = await new Promise<Blob>((resolve, reject) =>
      selected.toBlob((b) => (b ? resolve(b) : reject())),
    );
    link.download = 'invitation-' + (index + 1) + '.png';
  } else {
    const { PDFDocument } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    for (const canvas of canvases) {
      const image = await pdf.embedJpg(canvas.toDataURL('image/jpeg', 0.96));
      pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
    }
    blob = new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' });
    link.download = 'invitation.pdf';
  }
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
