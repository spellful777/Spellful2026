/** The animated horoscope: a night sky, the sign drawing itself in, and today's reading. */
import type { DailyHoroscope } from '../horoscope-engine';
import { formatHoroscopeDate } from '../horoscope-date';
import { getMoonPhase } from '../moon-phase-engine';
import { HOOK_BASELINE, layoutReel, type ReelFace } from './layout';
import { SIGN_ART, type SignArt } from './sign-art';
import textFont from '../../assets/horoscope-card-fonts/CormorantGaramond-SemiBold.woff?url';
import italicFont from '../../assets/horoscope-card-fonts/CormorantGaramond-SemiBoldItalic.woff?url';
import hookFont from '../../assets/horoscope-card-fonts/CormorantGaramond-BoldItalic.woff?url';
import labelFont from '../../assets/horoscope-card-fonts/Raleway-SemiBold.woff?url';
import logoUrl from '../../assets/horoscope-names/logo.webp?url';

export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;
/** Every word is on screen by 7 seconds. The rest is a pause to read it and find the link. */
export const REEL_SECONDS = 12;

const names = import.meta.glob<string>('../../assets/horoscope-names/*.webp', { import: 'default', query: '?url' });
const GOLD = '#c9a54a';
const PALE_GOLD = '#f3dc98';
const WHITE = '#f6f3ff';
const LAVENDER = '#b9a5dc';
const FACE: Record<ReelFace, string> = { hook: '"Spellful Reel Hook"', text: '"Spellful Reel Text"', itemItalic: '"Spellful Reel Italic"' };
const LABEL = '"Spellful Reel Label"';
const SCALE = 3;
const CENTRE = { x: 180, y: 139 };
const ICON = 0.31;

let fonts: Promise<unknown> | null = null;
function loadFonts() {
  fonts ??= Promise.all(([
    ['Spellful Reel Text', textFont], ['Spellful Reel Italic', italicFont], ['Spellful Reel Hook', hookFont], ['Spellful Reel Label', labelFont],
  ] as const).map(async ([family, url]) => { document.fonts.add(await new FontFace(family, `url(${url})`).load()); }))
    .catch(error => { fonts = null; throw error; });
  return fonts;
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function layer(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  return [canvas, ctx];
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
/** Eased progress from 0 to 1, starting at `from` and lasting `length` seconds. */
const settle = (time: number, from: number, length: number) => 1 - (1 - clamp((time - from) / length)) ** 3;
const ease = (time: number, from: number, length: number) => { const u = clamp((time - from) / length); return u * u * (3 - 2 * u); };
/** Repeatable random numbers, so the sky is the same in every reel. */
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

interface Star { x: number; y: number; radius: number; light: number; glow: boolean; flicker: number; slow: number; fast: number; phase: number; color: string }
function makeStars(): Star[] {
  const next = random(20261);
  const colors = ['202,216,255', '226,232,255', '255,255,255', '255,244,232', '255,226,196'];
  return Array.from({ length: 620 }, (_, index) => {
    const size = next() ** 4.2;
    let x = next() * 360;
    let y = next() * 640;
    if (index % 5 < 2) { // more of them along a faint Milky Way
      const along = next();
      const off = (next() + next() + next() - 1.5) * 70;
      x = -20 + along * 400 + off * 0.6;
      y = 600 - along * 560 + off;
    }
    return {
      x, y, radius: 0.22 + 0.72 * size, light: 0.2 + 0.75 * size ** 0.55, glow: size > 0.42, flicker: 0.18 + 0.5 * next(),
      slow: 4 + Math.floor(next() * 9), fast: 15 + Math.floor(next() * 17), phase: next() * 6.28, color: colors[Math.floor(next() * next() * 5)],
    };
  });
}

function paintSky(ctx: CanvasRenderingContext2D) {
  const violet = ctx.createRadialGradient(540, 520, 0, 540, 520, 1150);
  violet.addColorStop(0, '#46185c');
  violet.addColorStop(0.5, '#210d2a');
  violet.addColorStop(1, '#110915');
  ctx.fillStyle = violet;
  ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);
  ctx.save();
  ctx.translate(540, 960);
  ctx.rotate(-Math.atan2(560, 400));
  ctx.globalCompositeOperation = 'screen';
  const next = random(77);
  for (let i = 0; i < 70; i++) {
    const x = (next() - 0.5) * 2300;
    const y = (next() + next() - 1) * 210;
    const radius = 120 + next() * 220;
    const tint = next() < 0.5 ? '146,84,178' : '162,92,190';
    const haze = ctx.createRadialGradient(x, y, 0, x, y, radius);
    haze.addColorStop(0, `rgba(${tint},0.05)`);
    haze.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = haze;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  ctx.restore();
  // Fine grain keeps the dark gradients from showing bands after the apps compress the video.
  const pixels = ctx.getImageData(0, 0, REEL_WIDTH, REEL_HEIGHT);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (next() - 0.5) * 6;
    pixels.data[i] += grain;
    pixels.data[i + 1] += grain;
    pixels.data[i + 2] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.scale(SCALE, SCALE);
  ctx.strokeStyle = GOLD;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.stroke(new Path2D('M30 26H330Q330 42 346 42V598Q330 598 330 614H30Q30 598 14 598V42Q30 42 30 26Z'));
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 0.5;
  ctx.stroke(new Path2D('M35 31H325Q327 45 341 47V593Q327 595 325 609H35Q33 595 19 593V47Q33 45 35 31Z'));
  ctx.restore();
}

interface Stroke { path: Path2D; length: number; apply: (ctx: CanvasRenderingContext2D) => void }
function strokesOf(art: SignArt): Stroke[] {
  const probe = (d: string, apply: Stroke['apply']) => d.split(/(?=M)/).map(piece => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    element.setAttribute('d', piece);
    return { path: new Path2D(piece), length: element.getTotalLength(), apply };
  });
  const flip = (ctx: CanvasRenderingContext2D) => ctx.scale(-1, 1);
  const list: Stroke[] = [];
  if (art.half) list.push(...probe(art.half, () => undefined), ...probe(art.half, flip));
  for (const part of art.parts ?? []) for (const side of part.mirrored ? [1, -1] : [1]) {
    list.push(...probe(part.d, ctx => { ctx.translate(part.x, part.y); ctx.rotate(part.turn * Math.PI / 180); ctx.scale(part.scale * side, part.scale); }));
  }
  if (art.whole) list.push(...probe(art.whole, () => undefined));
  return list;
}

/** A soft copy made by shrinking and three box blurs, since Safari has no canvas blur. */
function glowOf(source: HTMLCanvasElement, color: [number, number, number], radius: number): HTMLCanvasElement {
  const size = source.width / 4;
  const [canvas, ctx] = layer(size, size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, size, size);
  const image = ctx.getImageData(0, 0, size, size);
  let alpha = new Float32Array(size * size);
  for (let i = 0; i < alpha.length; i++) alpha[i] = image.data[i * 4 + 3];
  for (let pass = 0; pass < 6; pass++) {
    const across = pass % 2 === 0;
    const out = new Float32Array(alpha.length);
    for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
      let sum = 0;
      for (let shift = -radius; shift <= radius; shift++) {
        const at = (across ? column : row) + shift;
        if (at >= 0 && at < size) sum += alpha[across ? row * size + at : at * size + column];
      }
      out[row * size + column] = sum / (2 * radius + 1);
    }
    alpha = out;
  }
  for (let i = 0; i < alpha.length; i++) {
    [image.data[i * 4], image.data[i * 4 + 1], image.data[i * 4 + 2]] = color;
    image.data[i * 4 + 3] = alpha[i];
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// Start, end, when, seconds of flight, brightness. Both fly the same way, as in a real shower.
const METEORS = [
  { from: [338, 338], to: [84, 472], at: 0.55, flight: 0.62, light: 1 },
  { from: [268, 33], to: [234, 51], at: 7.9, flight: 0.24, light: 0.7 },
] as const;
function drawMeteor(ctx: CanvasRenderingContext2D, time: number, meteor: typeof METEORS[number]) {
  const u = (time - meteor.at) / meteor.flight;
  if (u <= 0 || u >= 1.7) return;
  const dx = meteor.to[0] - meteor.from[0];
  const dy = meteor.to[1] - meteor.from[1];
  const length = Math.hypot(dx, dy);
  const head = Math.min(u, 1);
  const tail = Math.min(Math.max(0, u - 0.42), 1);
  if (tail >= head) return;
  const hx = meteor.from[0] + dx * head;
  const hy = meteor.from[1] + dy * head;
  const tx = meteor.from[0] + dx * tail;
  const ty = meteor.from[1] + dy * tail;
  const nx = -dy / length;
  const ny = dx / length;
  const light = meteor.light * Math.min(1, u * 5) * (u < 0.8 ? 1 : Math.max(0, 1 - (u - 0.8) / 0.9));
  for (const [width, alpha] of [[2.6, 0.13], [1.25, 0.4], [0.6, 1]]) {
    const trail = ctx.createLinearGradient(tx, ty, hx, hy);
    trail.addColorStop(0, 'rgba(190,170,255,0)');
    trail.addColorStop(0.55, `rgba(206,200,255,${0.28 * alpha})`);
    trail.addColorStop(1, `rgba(255,255,255,${alpha})`);
    ctx.globalAlpha = light;
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(hx + nx * width / 2, hy + ny * width / 2);
    ctx.arc(hx, hy, width / 2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
    ctx.fill();
  }
  if (u < 1.1) {
    const radius = 8 * meteor.light + 2;
    const flare = ctx.createRadialGradient(hx, hy, 0, hx, hy, radius);
    flare.addColorStop(0, 'rgba(255,255,255,0.95)');
    flare.addColorStop(0.15, 'rgba(225,220,255,0.45)');
    flare.addColorStop(1, 'rgba(190,170,255,0)');
    ctx.globalAlpha = light * (u < 0.9 ? 1 : Math.max(0, 1 - (u - 0.9) * 5));
    ctx.fillStyle = flare;
    ctx.fillRect(hx - radius, hy - radius, 2 * radius, 2 * radius);
  }
}

function drawGlint(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, light: number, turn: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = light;
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.9);
  halo.addColorStop(0, 'rgba(240,222,255,0.6)');
  halo.addColorStop(0.4, 'rgba(214,160,255,0.18)');
  halo.addColorStop(1, 'rgba(200,130,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-size, -size, 2 * size, 2 * size);
  ctx.rotate(turn);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const reach = i % 2 ? size * 0.72 : size;
    const angle = i * Math.PI / 2;
    ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    ctx.lineTo(Math.cos(angle + Math.PI / 4) * size * 0.105, Math.sin(angle + Math.PI / 4) * size * 0.105);
  }
  ctx.fill();
  ctx.restore();
}

function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, illumination: number, waxing: boolean) {
  ctx.fillStyle = '#4a3564';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  // Northern view: a waxing moon is lit on the right. The shadow's edge is half an ellipse.
  ctx.save();
  ctx.translate(x, y);
  if (!waxing) ctx.scale(-1, 1);
  ctx.fillStyle = PALE_GOLD;
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
  ctx.ellipse(0, 0, Math.abs(1 - illumination / 50) * radius, radius, 0, Math.PI / 2, -Math.PI / 2, illumination < 50);
  ctx.fill();
  ctx.restore();
}

export interface ReelScene { canvas: HTMLCanvasElement; draw: (seconds: number) => void }

export async function createReelScene(horoscope: DailyHoroscope): Promise<ReelScene> {
  const loadName = names[`../../assets/horoscope-names/${horoscope.sign}.webp`];
  if (!loadName) throw new Error('No artwork for this sign');
  const [name, logo] = await Promise.all([loadName().then(loadImage), loadImage(logoUrl), loadFonts()]);
  const art = SIGN_ART[horoscope.sign];
  const [canvas, ctx] = layer(REEL_WIDTH, REEL_HEIGHT);

  const layout = layoutReel({ headline: horoscope.headline, body: horoscope.body, dos: horoscope.do, donts: horoscope.dont }, (value, face) => {
    ctx.font = `100px ${FACE[face]}`;
    return ctx.measureText(value).width / 100;
  });
  if (!layout) throw new Error('This reading does not fit the reel');

  // Still layers, drawn once
  const [sky, skyCtx] = layer(REEL_WIDTH, REEL_HEIGHT);
  paintSky(skyCtx);
  const stars = makeStars();
  const [nameLayer, nameCtx] = layer(name.naturalWidth, name.naturalHeight);
  const BOX = 720;
  const [drawing, drawingCtx] = layer(BOX, BOX);
  const [gleam, gleamCtx] = layer(BOX, BOX);
  const strokes = strokesOf(art);
  const drawSign = (time: number) => {
    drawingCtx.setTransform(1, 0, 0, 1, 0, 0);
    drawingCtx.clearRect(0, 0, BOX, BOX);
    drawingCtx.strokeStyle = '#ffffff';
    drawingCtx.lineWidth = 5.5;
    drawingCtx.lineJoin = drawingCtx.lineCap = 'round';
    strokes.forEach((stroke, index) => {
      const progress = ease(time, 0.5 + 0.9 * index / strokes.length, 0.8);
      if (progress <= 0) return;
      drawingCtx.setTransform(SCALE * ICON, 0, 0, SCALE * ICON, BOX / 2, BOX / 2);
      drawingCtx.rotate((art.turn ?? 0) * Math.PI / 180);
      stroke.apply(drawingCtx);
      drawingCtx.setLineDash(progress < 1 ? [stroke.length * progress, 9999] : []);
      drawingCtx.stroke(stroke.path);
    });
  };
  drawSign(REEL_SECONDS);
  const halo = glowOf(drawing, [201, 139, 255], 3);
  const shine = glowOf(drawing, [240, 214, 255], 2);
  let finished = true;

  const angle = (art.turn ?? 0) * Math.PI / 180;
  const corners = art.glints.map(([x, y]) => [
    CENTRE.x + (x * Math.cos(angle) - y * Math.sin(angle)) * ICON, CENTRE.y + (x * Math.sin(angle) + y * Math.cos(angle)) * ICON,
  ]);
  const sparkles = Array.from({ length: 21 }, (_, index) => ({
    corner: index % 4 === 0 ? 0 : 1 + index * 3 % (corners.length - 1), at: 2.2 + index * 0.45, size: index % 4 === 0 ? 1 : 0.6 + (index * 7 % 5) * 0.06,
  }));

  const date = formatHoroscopeDate(horoscope.date, { month: 'long', day: 'numeric', year: 'numeric' });
  const moon = getMoonPhase();
  const phase = moon.phase.charAt(0) + moon.phase.slice(1).toLowerCase();
  ctx.font = `11.5px ${LABEL}`;
  const dateWidth = ctx.measureText(date).width;
  const dateLeft = 180 - (dateWidth + 20 + ctx.measureText(phase).width) / 2;

  const write = (value: string, x: number, y: number, size: number, family: string, color: string, align: CanvasTextAlign, shown = 1) => {
    if (shown <= 0) return;
    ctx.globalAlpha = shown;
    ctx.font = `${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y + (1 - shown) * 7);
    ctx.globalAlpha = 1;
  };

  const drawStars = (time: number) => {
    const turn = 2 * Math.PI * time / REEL_SECONDS;
    for (const star of stars) {
      let dim = 1;
      if (star.x > 36 && star.x < 324) {
        if ((star.y > 50 && star.y < 72) || (star.y > 205 && star.y < 325)) continue;
        if (star.y >= 325 && star.y < 555) dim = 1 - ease(time, 1.2, 0.9) * (star.light > 0.3 ? 1 : 0.75);
      }
      // Uneven flicker, as air does to starlight
      const light = star.light * dim * (1 - star.flicker * (0.5 + 0.28 * Math.sin(star.slow * turn + star.phase) + 0.22 * Math.sin(star.fast * turn + star.phase * 2.3)));
      if (light < 0.01) continue;
      ctx.globalAlpha = light;
      if (star.glow) {
        const reach = star.radius * 7;
        const glow = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, reach);
        glow.addColorStop(0, `rgba(${star.color},0.42)`);
        glow.addColorStop(0.35, `rgba(${star.color},0.1)`);
        glow.addColorStop(1, `rgba(${star.color},0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(star.x - reach, star.y - reach, 2 * reach, 2 * reach);
      }
      ctx.fillStyle = `rgb(${star.color})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, 7);
      ctx.fill();
    }
  };

  const drawConstellation = (time: number) => {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.55;
    art.lines.forEach(([from, to], index) => {
      const progress = ease(time, 0.2 + index * 1.2 / art.lines.length, 0.3);
      if (!progress) return;
      const [ax, ay] = art.stars[from];
      const [bx, by] = art.stars[to];
      ctx.beginPath();
      ctx.moveTo(ax, ay - 40);
      ctx.lineTo(ax + (bx - ax) * progress, ay - 40 + (by - ay) * progress);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    art.stars.forEach(([x, starY, size], index) => {
      const y = starY - 40;
      const radius = size * (1 + 0.18 * Math.sin(time * 2.5 + index * 1.7));
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 4);
      glow.addColorStop(0, 'rgba(243,220,152,0.55)');
      glow.addColorStop(1, 'rgba(243,220,152,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 20, y - 20, 40, 40);
      ctx.fillStyle = PALE_GOLD;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 7);
      ctx.fill();
    });
  };

  const drawSignMagic = (time: number) => {
    if (time < 2.4 || !finished) { drawSign(time); finished = time >= 2.4; }
    const left = CENTRE.x - 120;
    const top = CENTRE.y - 120;
    const awake = ease(time, 1.4, 0.9);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = awake * (0.62 + 0.5 * (0.5 + 0.5 * Math.sin((time - 1.6) * 2 * Math.PI / 3.2)));
    ctx.drawImage(halo, left, top, 240, 240);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - awake * 0.08;
    ctx.drawImage(drawing, left, top, 240, 240);
    for (const start of [2.1, 4.6, 7.6, 10.2]) { // light travelling along the lines
      const u = (time - start) / 1.35;
      if (u <= 0 || u >= 1) continue;
      const at = -120 + u * u * (3 - 2 * u) * 960;
      gleamCtx.globalCompositeOperation = 'source-over';
      gleamCtx.clearRect(0, 0, BOX, BOX);
      gleamCtx.drawImage(shine, 0, 0, BOX, BOX);
      gleamCtx.globalCompositeOperation = 'source-in';
      const band = gleamCtx.createLinearGradient(at - 95, BOX - at + 95, at + 95, BOX - at - 95);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.3, 'rgba(222,170,255,0.75)');
      band.addColorStop(0.5, 'rgba(255,255,255,1)');
      band.addColorStop(0.7, 'rgba(255,226,170,0.75)');
      band.addColorStop(1, 'rgba(255,255,255,0)');
      gleamCtx.fillStyle = band;
      gleamCtx.fillRect(0, 0, BOX, BOX);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.sin(Math.PI * u) ** 0.5;
      ctx.drawImage(gleam, left, top, 240, 240);
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const sparkle of sparkles) {
      const u = (time - sparkle.at) / 0.8;
      if (u <= 0 || u >= 1) continue;
      const light = Math.sin(Math.PI * u) ** 1.6;
      const [x, y] = corners[sparkle.corner];
      drawGlint(ctx, x, y, 15 * sparkle.size * (0.45 + 0.55 * light), light, 0.25 * (u - 0.5));
    }
    ctx.globalAlpha = 1;
  };

  const drawName = (time: number) => {
    nameCtx.globalCompositeOperation = 'source-over';
    nameCtx.clearRect(0, 0, nameLayer.width, nameLayer.height);
    nameCtx.drawImage(name, 0, 0);
    for (const start of [0.25, 6.2]) {
      const u = (time - start) / 1.1;
      if (u <= 0 || u >= 1) continue;
      nameCtx.globalCompositeOperation = 'source-atop';
      const at = -60 + u * 1200;
      const flash = nameCtx.createLinearGradient(at - 102, 0, at + 102, 54);
      flash.addColorStop(0, 'rgba(255,250,240,0)');
      flash.addColorStop(0.5, 'rgba(255,250,240,0.95)');
      flash.addColorStop(1, 'rgba(255,250,240,0)');
      nameCtx.fillStyle = flash;
      nameCtx.fillRect(0, 0, nameLayer.width, nameLayer.height);
    }
    ctx.drawImage(nameLayer, 0, 193.3, 360, nameLayer.height / SCALE);
  };

  const drawWords = (time: number) => {
    write(date, dateLeft, 64, 11.5, LABEL, LAVENDER, 'left');
    drawMoon(ctx, dateLeft + dateWidth + 10, 60, 4.6, moon.illumination, moon.elongation < 180);
    write(phase, dateLeft + dateWidth + 20, 64, 11.5, LABEL, LAVENDER, 'left');
    const { hook, reading, item, air } = layout;
    let y = HOOK_BASELINE;
    for (const line of hook.lines) { write(line, 180, y, hook.size, FACE.hook, PALE_GOLD, 'center'); y += hook.leading; }
    y += 27 - hook.leading + air;
    reading.lines.forEach((line, index) => { write(line, 180, y, reading.size, FACE.text, WHITE, 'center', settle(time, 1.5 + index * 0.2, 0.6)); y += reading.leading; });
    y += 15 - reading.leading + air;
    const rule = ease(time, 2.9, 0.6);
    ctx.fillStyle = 'rgba(201,165,74,0.45)';
    ctx.fillRect(180 - 134 * rule, y, 268 * rule, 0.7);
    y += 21 + air;
    const label = (value: string, x: number, shown: number) => {
      let at = x;
      for (const letter of value) { write(letter, at, y, 10, LABEL, GOLD, 'left', shown); at += ctx.measureText(letter).width + 2.8; }
    };
    label('DO', 46, settle(time, 3.1, 0.5));
    label("DON'T", 192, settle(time, 3.7, 0.5));
    y += 21 + air;
    item.do.forEach((line, index) => write(line, 46, y + index * item.leading, item.size, FACE.text, WHITE, 'left', settle(time, 3.2, 0.6)));
    item.dont.forEach((line, index) => write(line, 192, y + index * item.leading, item.size, FACE.itemItalic, LAVENDER, 'left', settle(time, 3.8, 0.6)));
    const call = settle(time, 5.6, 0.6);
    if (call > 0) {
      ctx.globalAlpha = call;
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.roundRect(72, layout.bottom - 43, 216, 27, 13.5);
      ctx.fill();
      ctx.globalAlpha = 1;
      const article = /^[AEIOU]/.test(horoscope.sign) ? 'an' : 'a';
      write(`Send this to ${article} ${horoscope.sign}`, 180, layout.bottom - 25, 13.5, LABEL, '#0b0a16', 'center', call);
      write('Read yours at spellful.com', 180, layout.bottom, 12.5, LABEL, WHITE, 'center', settle(time, 6.1, 0.6));
    }
    ctx.drawImage(logo, 136, 561, 88, 88 * logo.naturalHeight / logo.naturalWidth);
  };

  return {
    canvas,
    draw(time) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(sky, 0, 0);
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.lineJoin = ctx.lineCap = 'round';
      drawStars(time);
      for (const meteor of METEORS) drawMeteor(ctx, time, meteor);
      drawConstellation(time);
      drawSignMagic(time);
      drawName(time);
      drawWords(time);
    },
  };
}
