import type { CSSProperties } from 'react';
import { cardToSlug } from '@/lib/tarot-data';
import { useSensory } from '@/lib/sensory';

/** x, y and width, as percentages of the card. These sit exactly on the stars printed on it. */
type Star = readonly [x: number, y: number, size: number];
const mirror = (stars: Star[]): Star[] => stars.flatMap(([x, y, size]): Star[] => [[x, y, size], [100 - x, y, size]]);
const flip = (stars: Star[]): Star[] => stars.flatMap(([x, y, size]): Star[] => [[x, y, size], [x, 100 - y, size]]);

const FRONT: Star[] = [...mirror([[8.7, 5.3, 9], [14.3, 4.4, 4], [7.5, 8.8, 4]]), [50, 95.5, 5]];
const BACK: Star[] = flip([...mirror([[11.9, 6.9, 16], [18.2, 5.2, 4.5], [9, 10.5, 4.5]]), [50, 22.5, 14], [50, 10.3, 9.5]]);
const THE_STAR: Star[] = [[41.5, 10.0, 10.1], [65.8, 10.4, 9.4], [51.5, 21.6, 34], [29.1, 14.7, 11.0], [77.0, 16.8, 10.4], [23.0, 21.1, 8.6], [77.8, 24.6, 8.9], [27.6, 26.9, 5.8], [70.0, 31.1, 7.8], [38.7, 32.3, 8.4], [55.5, 34.8, 5.8]];

// The same seeded numbers as TwinkleStars, so the server and the browser draw the same sky.
const sr = (seed: number) => { const x = Math.sin(seed + 1) * 10000; return x - Math.floor(x); };

/** Small round stars like the site's night sky, kept to the dark parts of the card. */
function dust(back: boolean): Star[] {
  const stars: Star[] = [];
  for (let i = 0; stars.length < (back ? 34 : 18) && i < 400; i++) {
    const x = 6 + sr(i * 5 + 10) * 88, y = 4 + sr(i * 5 + 11) * 92;
    const clear = back
      ? Math.hypot((x - 50) * 0.579, y - 50) > 25
      : (y > 84.5 && Math.abs(x - 50) > (y < 94 ? 36 : 22)) || (y < 9 && Math.abs(x - 50) > 26 + y * 1.6);
    if (clear) stars.push([x, y, 1.1 + sr(i * 3) * 1.3]);
  }
  return stars;
}
const FRONT_DUST = dust(false), BACK_DUST = dust(true);

const timing = (seed: number): CSSProperties => ({
  animationDuration: `${2.5 + sr(seed * 3 + 1) * 3.5}s`,
  animationDelay: `${-sr(seed * 3 + 2) * 6}s`,
});

/**
 * Light that travels across the gold on a tarot card, and stars that twinkle like the site's night sky.
 * Place it over the card image, in a positioned parent of the same size, with the same object-fit as the image.
 */
export function TarotShimmer({ name, fit = 'cover', reversed = false, delay = 0 }: {
  name?: string; fit?: 'cover' | 'contain'; reversed?: boolean; delay?: number;
}) {
  if (!useSensory().animations) return null;
  const slug = name ? cardToSlug(name) : 'card-back';
  const mask = `url("/assets/media/tarot-celestial/foil/${slug}.webp") center / 100% 100% no-repeat`;
  const seed = [...slug].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  const stars = name ? (slug === 'the-star' ? [...FRONT, ...THE_STAR] : FRONT) : BACK;
  return (
    <span aria-hidden="true" className={`tarot-shimmer tarot-shimmer-${fit}`}
      style={{ '--shimmer-delay': `${delay}s`, rotate: reversed ? '180deg' : undefined } as CSSProperties}>
      <span className="tarot-shimmer-sheen" />
      <span className="tarot-shimmer-gold" style={{ WebkitMask: mask, mask }}><span /></span>
      {(name ? FRONT_DUST : BACK_DUST).map(([x, y, size], i) => (
        <b key={i} style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, ...timing(seed + i) }} />
      ))}
      {stars.map(([x, y, size], i) => (
        <i key={i} style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, ...timing(seed + i + 50) }} />
      ))}
    </span>
  );
}
