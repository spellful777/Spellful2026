/** Draws one frame of the moon video. It shares the horoscope card's sky, frame, stars, logo and lettering. */
import type { MoonPhaseResult } from './moon-phase-engine';
import { CARD_STARS } from './moon-video-stars';

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const SECONDS = 12;

export interface MoonScene {
  moon: MoonPhaseResult;
  sign: string;
  /** Turn of the moon's north from straight up, counterclockwise, in degrees. */
  tilt: number;
  date: string;
  /** Where the moon is for this person, when their exact location is known. */
  local: string | null;
  whisper: string;
}

const GOLD = '#c9a54a';
/** The site's gold, hsl(44 54% 54%). */
const GLOW = '201,170,74';
const PALE_GOLD = '#f3dc98';
const WHITE = '#f6f3ff';
const LAVENDER = '#b9a5dc';
const TEXT = '"Spellful Card Text"';
const ITALIC = '"Spellful Card Italic"';
const LABEL = '"Spellful Card Label"';
const TURN = Math.PI * 2;
const MOON_X = 540;
const MOON_Y = 650;
const RADIUS = 285;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const during = (time: number, from: number, to: number) => clamp((time - from) / (to - from));
const easeOut = (value: number) => 1 - (1 - value) ** 3;
/** Gentle at both ends and steady between, so the shadow never rushes. */
const easeInOut = (value: number) => (1 - Math.cos(Math.PI * value)) / 2;

// ── Moon surface ─────────────────────────────────────────────────────────────

const hash = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = (x - ix) ** 2 * (3 - 2 * (x - ix));
  const fy = (y - iy) ** 2 * (3 - 2 * (y - iy));
  const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
  const bottom = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}
const layered = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 9, y * 9) * 0.08;

/** The dark seas, as seen with the moon's north up: x, y, width, height, depth. */
const SEAS = [
  [-0.3, -0.42, 0.33, 0.28, 0.34], [0.2, -0.36, 0.2, 0.19, 0.36], [0.35, -0.11, 0.24, 0.19, 0.38], [0.66, -0.29, 0.12, 0.09, 0.36],
  [0.6, 0.08, 0.16, 0.2, 0.28], [0.4, 0.23, 0.12, 0.12, 0.26], [-0.6, -0.1, 0.24, 0.42, 0.28], [-0.3, 0.17, 0.24, 0.15, 0.24],
  [-0.18, 0.37, 0.22, 0.17, 0.26], [-0.55, 0.42, 0.13, 0.12, 0.3], [-0.05, -0.76, 0.42, 0.07, 0.1],
] as const;
/** Bright young craters: x, y, size, reach of their rays. */
const CRATERS = [[-0.1, 0.72, 0.035, 0.62], [-0.33, -0.15, 0.03, 0.24], [-0.6, -0.13, 0.02, 0.15], [0.52, 0.3, 0.02, 0.12], [-0.66, -0.39, 0.018, 0.08]] as const;

function brightness(x: number, y: number): number {
  const wobble = layered(x * 5 + 9, y * 5 + 4) - 0.5;
  let light = 1.02 + (layered(x * 9, y * 9) - 0.5) * 0.24;
  let sea = 0;
  for (const [sx, sy, width, height, depth] of SEAS) {
    const distance = Math.hypot((x - sx) / width, (y - sy) / height) + wobble * 1.3;
    sea = Math.max(sea, depth * 0.85 * clamp((1.25 - distance) / 0.75));
  }
  light -= sea;
  for (const [cx, cy, size, reach] of CRATERS) {
    const distance = Math.hypot(x - cx, y - cy);
    if (distance < size) light -= 0.08;
    else if (distance < size * 1.6) light += 0.14;
    else if (distance < reach) {
      const angle = Math.atan2(y - cy, x - cx);
      light += 0.15 * (1 - distance / reach) * clamp(noise(angle * 5 + 20, 3) * 2.6 - 1.1);
    }
  }
  return light;
}

/** Lights the moon for any phase. The surface is worked out once, then each phase is only shading. */
export function createMoon(tilt: number) {
  const size = RADIUS * 2 + 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const angle = tilt * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const surface = new Float32Array(size * size);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px + 0.5 - size / 2) / RADIUS;
    const y = (py + 0.5 - size / 2) / RADIUS;
    if (x * x + y * y > 1.02) continue;
    surface[py * size + px] = brightness(x * cos - y * sin, x * sin + y * cos);
  }
  let drawn = NaN;
  return (elongation: number) => {
    if (elongation === drawn) return canvas;
    drawn = elongation;
    const e = elongation * Math.PI / 180;
    // A waxing moon is lit from its own west, the right-hand side when north is up.
    const sideX = Math.sin(e) * cos;
    const sideY = -Math.sin(e) * sin;
    const front = -Math.cos(e);
    for (let py = 0, i = 0; py < size; py++) for (let px = 0; px < size; px++, i++) {
      const x = (px + 0.5 - size / 2) / RADIUS;
      const y = (py + 0.5 - size / 2) / RADIUS;
      const square = x * x + y * y;
      if (square > 1.02) continue;
      const z = Math.sqrt(Math.max(0, 1 - square));
      const facing = x * sideX + y * sideY + z * front;
      const lit = clamp((facing + 0.015 + (surface[i] - 0.9) * 0.05) / 0.16) * (0.88 + 0.12 * clamp(facing));
      const shade = surface[i] * (0.8 + 0.2 * z);
      const at = i * 4;
      image.data[at] = 255 * shade * lit + 50 * shade * (1 - lit);
      image.data[at + 1] = 238 * shade * lit + 35 * shade * (1 - lit);
      image.data[at + 2] = 198 * shade * lit + 74 * shade * (1 - lit);
      image.data[at + 3] = 255 * clamp((1 - Math.sqrt(square)) * RADIUS + 0.5);
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  };
}

// ── Sky ──────────────────────────────────────────────────────────────────────

/** Gold light spreading out from the moon's edge. */
function halo(ctx: CanvasRenderingContext2D, reach: number, alpha: number) {
  const outer = RADIUS + reach;
  const gradient = ctx.createRadialGradient(MOON_X, MOON_Y, RADIUS * 0.9, MOON_X, MOON_Y, outer);
  for (let step = 0; step <= 8; step++) gradient.addColorStop(step / 8, `rgba(${GLOW},${alpha * (1 - step / 8) ** 2.4})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(MOON_X - outer, MOON_Y - outer, outer * 2, outer * 2);
}

function createStar(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [stop, color] of [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(236,240,255,.95)'], [0.26, 'rgba(178,190,255,.36)'], [1, 'rgba(150,140,255,0)']] as const) gradient.addColorStop(stop, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}

function drawStars(ctx: CanvasRenderingContext2D, star: HTMLCanvasElement, time: number) {
  CARD_STARS.forEach(([x, y, radius, bright], index) => {
    const speed = 1.1 + hash(index, 1) * 2;
    const twinkle = 0.5 + 0.5 * Math.sin(time * speed + hash(index, 2) * TURN);
    const size = Math.max(9, radius * 9) * (0.85 + 0.35 * twinkle);
    ctx.globalAlpha = clamp((0.35 + bright) * (0.28 + 0.72 * twinkle));
    ctx.drawImage(star, x - size / 2, y - size / 2, size, size);
    if (index < 9 && twinkle > 0.6) {
      const reach = size * 0.95 * (twinkle - 0.6) / 0.4;
      ctx.globalAlpha = (twinkle - 0.6) / 0.4 * 0.8;
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      for (let point = 0; point < 8; point++) {
        const length = point % 2 ? 1.4 : reach;
        ctx.lineTo(x + Math.cos(point * TURN / 8) * length, y + Math.sin(point * TURN / 8) * length);
      }
      ctx.fill();
    }
  });
  const streak = during(time, 9.9, 10.7);
  if (streak > 0 && streak < 1) {
    const x = 90 + 330 * easeOut(streak);
    const y = 150 + 165 * easeOut(streak);
    const line = ctx.createLinearGradient(x, y, x - 170, y - 85);
    line.addColorStop(0, 'rgba(255,255,255,1)');
    line.addColorStop(1, 'rgba(180,190,255,0)');
    ctx.globalAlpha = Math.sin(streak * Math.PI);
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 170, y - 85);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ── Words ────────────────────────────────────────────────────────────────────

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

export function createMoonFrames(ctx: CanvasRenderingContext2D, sky: CanvasImageSource, scene: MoonScene) {
  const moon = createMoon(scene.tilt);
  const star = createStar();
  const end = scene.moon.elongation;
  // Always pass through a full moon on the way, so the change is easy to see.
  const start = end < 150 ? -360 : 0;
  const name = scene.moon.phase.toUpperCase();
  ctx.font = `100px ${TEXT}`;
  const nameSize = Math.min(112, 86_000 / ctx.measureText(name).width);
  ctx.font = `58px ${ITALIC}`;
  const whisper = wrap(ctx, scene.whisper, 800);

  const write = (text: string, y: number, size: number, family: string, color: string | CanvasGradient, shown: number, rise = 24) => {
    if (shown <= 0) return;
    ctx.globalAlpha = shown;
    ctx.font = `${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, 540, y + (1 - shown) * rise);
    ctx.globalAlpha = 1;
  };

  return (time: number) => {
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, WIDTH, HEIGHT);
    drawStars(ctx, star, time);

    const elongation = start + (end - start) * easeInOut(during(time, 0.6, 7.2));
    const lit = (1 - Math.cos(elongation * Math.PI / 180)) / 2;
    // The gold glow of the moon in the site's footer: two halos that swell and settle every four seconds.
    const pulse = (1 - Math.cos(time * TURN / 4)) / 2;
    const strength = 0.3 + 0.7 * lit;
    ctx.globalCompositeOperation = 'screen';
    halo(ctx, 150 + 130 * pulse, (0.6 + 0.3 * pulse) * strength);
    halo(ctx, 330 + 190 * pulse, (0.2 + 0.2 * pulse) * strength);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(moon(elongation), MOON_X - RADIUS - 1, MOON_Y - RADIUS - 1);

    write(scene.date, 196, 35, LABEL, LAVENDER, easeOut(during(time, 0.3, 1.3)));
    if (scene.local) write(scene.local, 250, 35, LABEL, PALE_GOLD, easeOut(during(time, 0.8, 1.8)));

    const chrome = ctx.createLinearGradient(0, 1105 - nameSize * 0.7, 0, 1105);
    for (const [stop, color] of [[0, '#ffffff'], [0.45, '#cdb4f2'], [0.55, '#8f6cc4'], [0.75, '#e6d6ff'], [1, '#a98bd6']] as const) chrome.addColorStop(stop, color);
    ctx.shadowColor = 'rgba(170,110,255,.8)';
    ctx.shadowBlur = 26;
    write(name, 1105, nameSize, TEXT, chrome, easeOut(during(time, 6.7, 7.7)));
    ctx.shadowBlur = 0;
    write(`${scene.moon.illumination}% illuminated  ·  Moon in ${scene.sign}`, 1172, 36, LABEL, PALE_GOLD, easeOut(during(time, 7.3, 8.2)));

    const rule = easeOut(during(time, 7.8, 8.7));
    if (rule > 0) {
      ctx.fillStyle = GOLD;
      ctx.globalAlpha = 0.6 * rule;
      ctx.fillRect(540 - 300 * rule, 1231, 280 * rule, 2);
      ctx.fillRect(560, 1231, 280 * rule, 2);
      ctx.globalAlpha = rule;
      ctx.beginPath();
      ctx.moveTo(540, 1222); ctx.lineTo(548, 1232); ctx.lineTo(540, 1242); ctx.lineTo(532, 1232);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    whisper.forEach((line, index) => write(line, 1328 + index * 72, 58, ITALIC, WHITE, easeOut(during(time, 8.2 + index * 0.5, 9.2 + index * 0.5))));
    write('Discover Your Moon', 1610, 52, TEXT, PALE_GOLD, easeOut(during(time, 9.8, 10.7)));
    write('spellful.com', 1800, 30, LABEL, WHITE, 1);
  };
}
