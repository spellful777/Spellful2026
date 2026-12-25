/** The animated horoscope: a night sky, the sign drawing itself in, and today's reading. */
import type { DailyHoroscope } from '../horoscope-engine';
import { loadCardFonts } from '../horoscope-card';
import { formatHoroscopeDate } from '../horoscope-date';
import { getMoonPhase } from '../moon-phase-engine';
import { HOOK_BASELINE, layoutReel } from './layout';
import { SIGN_ART } from './sign-art';
import {
  createSignDrawing, drawCall, drawConstellation, drawLogo, drawMeteor, drawStars, ease, FACE, GOLD_LINE, LABEL, LAVENDER, layer, loadLogo, loadSignName,
  makeStars, METEORS, PALE_GOLD, paintSky, REEL_HEIGHT, REEL_WIDTH, SCALE, settle, WHITE, write, writeLabel, type ReelScene,
} from './stage';

const PLACE = { x: 180, y: 139, scale: 1 };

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

export async function createReelScene(horoscope: DailyHoroscope): Promise<ReelScene> {
  const [name, logo] = await Promise.all([loadSignName(horoscope.sign), loadLogo(), loadCardFonts()]);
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
  const drawSign = createSignDrawing(ctx, horoscope.sign, PLACE);

  const date = formatHoroscopeDate(horoscope.date, { month: 'long', day: 'numeric', year: 'numeric' });
  const moon = getMoonPhase();
  const phase = moon.phase.charAt(0) + moon.phase.slice(1).toLowerCase();
  ctx.font = `11.5px ${LABEL}`;
  const dateWidth = ctx.measureText(date).width;
  const dateLeft = 180 - (dateWidth + 20 + ctx.measureText(phase).width) / 2;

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
    write(ctx, date, dateLeft, 64, 11.5, LABEL, LAVENDER, 'left');
    drawMoon(ctx, dateLeft + dateWidth + 10, 60, 4.6, moon.illumination, moon.elongation < 180);
    write(ctx, phase, dateLeft + dateWidth + 20, 64, 11.5, LABEL, LAVENDER, 'left');
    const { hook, reading, item, air } = layout;
    let y = HOOK_BASELINE;
    for (const line of hook.lines) { write(ctx, line, 180, y, hook.size, FACE.hook, PALE_GOLD, 'center'); y += hook.leading; }
    y += 27 - hook.leading + air;
    reading.lines.forEach((line, index) => { write(ctx, line, 180, y, reading.size, FACE.text, WHITE, 'center', settle(time, 1.5 + index * 0.2, 0.6)); y += reading.leading; });
    y += 15 - reading.leading + air;
    const rule = ease(time, 2.9, 0.6);
    ctx.fillStyle = GOLD_LINE;
    ctx.fillRect(180 - 134 * rule, y, 268 * rule, 0.7);
    y += 21 + air;
    writeLabel(ctx, 'DO', 46, y, settle(time, 3.1, 0.5));
    writeLabel(ctx, "DON'T", 192, y, settle(time, 3.7, 0.5));
    y += 21 + air;
    item.do.forEach((line, index) => write(ctx, line, 46, y + index * item.leading, item.size, FACE.text, WHITE, 'left', settle(time, 3.2, 0.6)));
    item.dont.forEach((line, index) => write(ctx, line, 192, y + index * item.leading, item.size, FACE.itemItalic, LAVENDER, 'left', settle(time, 3.8, 0.6)));
    const article = /^[AEIOU]/.test(horoscope.sign) ? 'an' : 'a';
    drawCall(ctx, `Send this to ${article} ${horoscope.sign}`, 'Read yours at spellful.com', layout.bottom, time, 5.6);
    drawLogo(ctx, logo);
  };

  return {
    canvas,
    draw(time) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(sky, 0, 0);
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.lineJoin = ctx.lineCap = 'round';
      drawStars(ctx, stars, time, star => {
        if (star.x <= 36 || star.x >= 324) return 1;
        if ((star.y > 50 && star.y < 72) || (star.y > 205 && star.y < 325)) return 0;
        return star.y >= 325 && star.y < 555 ? 1 - ease(time, 1.2, 0.9) * (star.light > 0.3 ? 1 : 0.75) : 1;
      });
      for (const meteor of METEORS) drawMeteor(ctx, time, meteor);
      drawConstellation(ctx, art, time, PLACE);
      drawSign(time);
      drawName(time);
      drawWords(time);
    },
  };
}
