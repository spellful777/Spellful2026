/** The animated Big Three: Sun, Moon and Rising arriving one after another. It shows signs only, never a name, date or place. */
import type { BigThree } from '../big-three-share';
import { loadCardFonts } from '../horoscope-card';
import { BIG_THREE_LINES, type BigThreePlace } from '../placement-meanings';
import { SIGN_ART } from './sign-art';
import {
  createSignDrawing, drawCall, drawConstellation, drawLogo, drawMeteor, drawStars, ease, FACE, GOLD_LINE, LABEL, LAVENDER, layer, loadLogo, loadSignName,
  makeStars, METEORS, PALE_GOLD, paintSky, REEL_HEIGHT, REEL_WIDTH, SCALE, settle, WHITE, write, writeLabel, type ReelScene,
} from './stage';

const TEXT_LEFT = 158;
const TEXT_WIDTH = 164;
/** Fits SAGITTARIUS, the longest name, between the drawing and the frame. */
const NAME_SCALE = 0.575;

/** The part of a name image that holds letters and their glow, so names of any length can start at the same place. */
function lettersOf(image: HTMLImageElement): { left: number; width: number } {
  const [, ctx] = layer(image.naturalWidth, image.naturalHeight);
  ctx.drawImage(image, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, image.naturalWidth, image.naturalHeight);
  let left = width;
  let right = 0;
  for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 235) { left = Math.min(left, x); right = Math.max(right, x); }
  }
  return { left, width: right - left };
}

export async function createBigThreeScene(signs: BigThree): Promise<ReelScene> {
  const placements: { place: BigThreePlace; label: string; meaning: string; sign: BigThree['sun'] }[] = [
    { place: 'sun', label: 'SUN', meaning: 'core self', sign: signs.sun },
    { place: 'moon', label: 'MOON', meaning: 'inner world', sign: signs.moon },
    ...(signs.rising ? [{ place: 'rising' as const, label: 'RISING', meaning: 'outer self', sign: signs.rising }] : []),
  ];
  const [logo, , ...names] = await Promise.all([loadLogo(), loadCardFonts(), ...placements.map(({ sign }) => loadSignName(sign))]);
  const [canvas, ctx] = layer(REEL_WIDTH, REEL_HEIGHT);
  const [sky, skyCtx] = layer(REEL_WIDTH, REEL_HEIGHT);
  paintSky(skyCtx);
  const stars = makeStars();

  const first = signs.rising ? 160 : 202;
  const step = signs.rising ? 119 : 150;
  const rows = placements.map((placement, index) => {
    const spot = { x: 88, y: first + index * step, scale: 0.84 };
    // Written for the place as well as the sign, so a shared sign never repeats itself.
    const lines = BIG_THREE_LINES[placement.place][placement.sign];
    return {
      ...placement, spot, lines, art: SIGN_ART[placement.sign], name: names[index], letters: lettersOf(names[index]),
      draw: createSignDrawing(ctx, placement.sign, spot), start: -0.35 + index * 1.7,
    };
  });

  // One text size for every row, small enough for the longest line, so no sign ever needs a third.
  ctx.font = `100px ${FACE.text}`;
  const widest = Math.max(...rows.flatMap(({ lines }) => lines.map(line => ctx.measureText(line).width / 100)));
  const wordSize = Math.min(16.5, TEXT_WIDTH / widest);

  return {
    canvas,
    draw(time) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(sky, 0, 0);
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.lineJoin = ctx.lineCap = 'round';
      drawStars(ctx, stars, time, star => {
        if (star.x <= 36 || star.x >= 324 || star.y > 540) return 1;
        if (star.y > 52 && star.y < 96) return 0;
        const index = Math.floor((star.y - first + step / 2) / step);
        const from = index < 0 ? 0 : (rows[index]?.start ?? 4.9);
        return star.x < 145 && index < rows.length ? 1 : 1 - ease(time, from, 0.8) * (star.light > 0.3 ? 1 : 0.7);
      });
      for (const meteor of METEORS) drawMeteor(ctx, time, meteor);

      write(ctx, signs.rising ? 'My Big Three' : 'My Sun and Moon', 180, 83, 35, FACE.hook, PALE_GOLD, 'center');
      rows.forEach((row, index) => {
        const own = time - row.start;
        const { x, y } = row.spot;
        drawConstellation(ctx, row.art, own, { x, y, scale: 0.6 });
        row.draw(own);
        // The first row is already there on the opening frame, so the cover says something.
        const shown = index === 0 ? 1 : settle(own, 0.3, 0.6);
        const after = writeLabel(ctx, row.label, TEXT_LEFT, y - 25, shown);
        write(ctx, row.meaning, after + 4, y - 25, 11.5, LABEL, LAVENDER, 'left', shown);
        if (shown > 0) {
          const { left, width } = row.letters;
          const margin = 24;
          ctx.globalAlpha = shown;
          ctx.drawImage(row.name, left - margin, 0, width + 2 * margin, row.name.naturalHeight,
            TEXT_LEFT - margin * NAME_SCALE / SCALE, y + 5 - 160 * NAME_SCALE / SCALE + (1 - shown) * 7,
            (width + 2 * margin) * NAME_SCALE / SCALE, row.name.naturalHeight * NAME_SCALE / SCALE);
          ctx.globalAlpha = 1;
        }
        row.lines.forEach((line, number) => write(ctx, line, TEXT_LEFT, y + 26 + number * 17, wordSize, FACE.text, WHITE, 'left', settle(own, 0.9, 0.6)));
        if (index) {
          const rule = ease(own, 0, 0.6);
          ctx.fillStyle = GOLD_LINE;
          ctx.fillRect(180 - 134 * rule, y - step / 2, 268 * rule, 0.7);
        }
      });
      drawCall(ctx, 'What’s your Big Three?', 'Find yours at spellful.com', 524, time, 5.3);
      drawLogo(ctx, logo);
    },
  };
}
