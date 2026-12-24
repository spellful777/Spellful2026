/** Shareable results at 9:16 and 4:5. Nothing private is accepted: no question, notes, name or birth details. */
import { Capacitor } from '@capacitor/core';

export type CardSize = 'story' | 'portrait';
export type ArtifactCard =
  | { kind: 'tarot'; name: string; line: string; image?: string; reversed?: boolean }
  | { kind: 'chart'; sun: string; moon: string; rising?: string }
  | { kind: 'question'; question: string };

const stamps = { tarot: 'spellful.com/tarot', chart: 'spellful.com/birth-chart', question: 'spellful.com' } as const;
const signs = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const glyphs = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map(glyph => glyph + '\uFE0E');

/** TikTok and Instagram cover the top and bottom of a story, so content stays between these lines. */
export function safeArea(size: CardSize) {
  return size === 'story' ? { width: 1080, height: 1920, top: 250, bottom: 1920 - 350 } : { width: 1080, height: 1350, top: 90, bottom: 1350 - 70 };
}

function lines(ctx: CanvasRenderingContext2D, text: string, width: number, most: number) {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  if (out.length > most) { out.length = most; out[most - 1] = out[most - 1]!.replace(/[\s,.;:]+$/, '') + '…'; }
  return out;
}
const loadImage = (src: string) => new Promise<HTMLImageElement | null>(resolve => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => resolve(image);
  image.onerror = () => resolve(null);
  image.src = src;
});

export async function drawArtifactCard(card: ArtifactCard, size: CardSize): Promise<Blob> {
  const { width, height, top, bottom } = safeArea(size);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Images are unavailable in this browser.');
  const serif = (px: number, style = '') => `${style} ${px}px "Cormorant Garamond", Georgia, serif`.trim();
  const sans = (px: number) => `${px}px Raleway, Helvetica, Arial, sans-serif`;
  await Promise.all([document.fonts?.load(serif(80)), document.fonts?.load(sans(32))]).catch(() => {});
  const gold = '#F4D37D'; const cream = '#FBF6EA'; const lavender = '#CDBBEE';

  const night = ctx.createLinearGradient(0, 0, 0, height);
  night.addColorStop(0, '#171029'); night.addColorStop(.55, '#2A1D45'); night.addColorStop(1, '#140E22');
  ctx.fillStyle = night; ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 4 ? 'rgba(251,246,234,.35)' : 'rgba(244,211,125,.55)';
    ctx.beginPath(); ctx.arc((i * 397) % width, (i * 731) % height, 1 + i % 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.textAlign = 'center';
  const middle = width / 2;
  const write = (text: string, y: number, font: string, color: string, most = 2, step = 1.18) => {
    ctx.font = font; ctx.fillStyle = color;
    const px = Number(/(\d+)px/.exec(font)![1]);
    const rows = lines(ctx, text, width - 160, most);
    rows.forEach((row, index) => ctx.fillText(row, middle, y + index * px * step));
    return y + rows.length * px * step;
  };
  const stampY = bottom - 8;

  if (card.kind === 'tarot') {
    const art = card.image ? await loadImage(card.image) : null;
    const textRoom = size === 'story' ? 430 : 400;
    const boxHeight = stampY - 40 - textRoom - top;
    if (art) {
      const scale = Math.min(boxHeight / art.height, 620 / art.width);
      const w = art.width * scale; const h = art.height * scale;
      ctx.save();
      ctx.translate(middle, top + h / 2);
      if (card.reversed) ctx.rotate(Math.PI);
      ctx.shadowColor = 'rgba(244,211,125,.35)'; ctx.shadowBlur = 50;
      ctx.drawImage(art, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else {
      ctx.font = serif(260); ctx.fillStyle = gold; ctx.fillText('✦', middle, top + boxHeight / 2 + 80);
    }
    let y = top + boxHeight + 90;
    y = write(card.name + (card.reversed ? ' (reversed)' : ''), y, serif(76, '600'), cream, 1);
    y = write(card.line, y - 10, sans(34), lavender, 2, 1.35);
    write('What do you see first?', y + 34, serif(56, 'italic'), gold, 1);
  } else if (card.kind === 'chart') {
    write('My Big Three', top + 80, serif(92, '600'), cream, 1);
    const radius = size === 'story' ? 250 : 190;
    const cy = top + 150 + radius;
    ctx.strokeStyle = gold; ctx.lineWidth = 4;
    for (const r of [radius, radius * .72]) { ctx.beginPath(); ctx.arc(middle, cy, r, 0, Math.PI * 2); ctx.stroke(); }
    const mine = [card.sun, card.moon, card.rising].filter(Boolean);
    // Only the three signs are marked. Exact planet positions could give away a birth date.
    signs.forEach((sign, index) => {
      const angle = Math.PI - index * Math.PI / 6;
      ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(middle + Math.cos(angle) * radius * .72, cy + Math.sin(angle) * radius * .72);
      ctx.lineTo(middle + Math.cos(angle) * radius, cy + Math.sin(angle) * radius); ctx.stroke();
      const mid = angle - Math.PI / 12;
      ctx.font = sans(radius * .17); ctx.fillStyle = mine.includes(sign) ? gold : 'rgba(205,187,238,.45)';
      ctx.fillText(glyphs[index]!, middle + Math.cos(mid) * radius * .86, cy + Math.sin(mid) * radius * .86 + radius * .06);
    });
    ctx.font = serif(radius * .5); ctx.fillStyle = gold; ctx.fillText('☽', middle, cy + radius * .17);
    let y = cy + radius + (size === 'story' ? 130 : 95);
    const rows = [['☉', 'Sun', card.sun], ['☽', 'Moon', card.moon], ...(card.rising ? [['↑', 'Rising', card.rising]] : [])];
    for (const [glyph, label, sign] of rows) y = write(`${glyph}  ${sign} ${label}`, y, serif(size === 'story' ? 78 : 66, '600'), cream, 1, 1.35);
    write('What’s your Big Three?', Math.min(y + 40, stampY - 80), serif(56, 'italic'), gold, 1);
  } else {
    let y = write('A question for witches', top + 70, sans(36), lavender, 1);
    y = write(card.question, y + 70, serif(84, '600'), cream, 4, 1.12);
    const boxTop = y + 10; const boxBottom = stampY - 170;
    ctx.strokeStyle = 'rgba(244,211,125,.7)'; ctx.lineWidth = 4; ctx.setLineDash([18, 14]);
    ctx.strokeRect(110, boxTop, width - 220, Math.max(150, boxBottom - boxTop)); ctx.setLineDash([]);
    write('Answer in one word', stampY - 90, serif(56, 'italic'), gold, 1);
  }
  ctx.globalAlpha = .7;
  ctx.font = sans(32); ctx.fillStyle = cream; ctx.fillText(stamps[card.kind], middle, stampY);
  ctx.globalAlpha = 1;
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Couldn’t make the image.')), 'image/png'));
}

/** Returns false when no share sheet can take an image. TikTok’s browser often cannot, and ignores downloads too. */
export async function shareImage(blob: Blob, name: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const [{ Directory, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]!);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const path = crypto.randomUUID() + '-' + name;
    const { uri } = await Filesystem.writeFile({ directory: Directory.Cache, path, data });
    try { await Share.share({ files: [uri] }); } finally { await Filesystem.deleteFile({ directory: Directory.Cache, path }); }
    return true;
  }
  const files = [new File([blob], name, { type: 'image/png' })];
  if (!navigator.canShare?.({ files })) return false;
  await navigator.share({ files });
  return true;
}
