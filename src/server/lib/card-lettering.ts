import type { CardStyleName } from '@/lib/card-look';
import type { FaceName } from './post-card.js';

/** One line of lettering. `scale` is relative to the size the card asks for. */
export type Lettering = { face: FaceName; fill: string; scale?: number; caps?: boolean; spacing?: number };
export type CardStyle = {
  title: Lettering; label: Lettering; line: Lettering; invite: Lettering;
  /** Sign names. Without a fill, each takes its sign's own color. */
  sign: Omit<Lettering, 'fill'> & { fill?: string };
  /** Members' own words. Never decorated, so they stay as written. */
  words: FaceName;
};

const white = '#FFFFFF', gold = '#D9B95B', lavender = '#C8BFE8', cream = '#FBF6EA', paleGold = '#F0DFA8';

export const cardStyles: Record<CardStyleName, CardStyle> = {
  classic: {
    title: { face: 'serif', fill: white }, sign: { face: 'serif' }, label: { face: 'noto', fill: lavender },
    line: { face: 'noto', fill: white }, invite: { face: 'noto', fill: gold }, words: 'serif',
  },
  // The site itself: Cormorant Garamond headings at a lighter weight, Raleway for everything small, gold for emphasis.
  site: {
    title: { face: 'serifMedium', fill: white, scale: 1.08 }, sign: { face: 'serifMedium', fill: gold }, label: { face: 'raleway', fill: lavender },
    line: { face: 'raleway', fill: white }, invite: { face: 'raleway', fill: gold }, words: 'serifMedium',
  },
  romantic: {
    title: { face: 'serifItalic', fill: gold, scale: 1.14 }, sign: { face: 'serifMedium', fill: cream },
    label: { face: 'serifItalic', fill: lavender, scale: 1.3 }, line: { face: 'serifItalic', fill: cream, scale: 1.3 },
    invite: { face: 'serifItalic', fill: gold, scale: 1.3 }, words: 'serifMedium',
  },
  engraved: {
    title: { face: 'serifMedium', fill: paleGold, scale: .84, caps: true, spacing: .14 }, sign: { face: 'serifMedium', fill: white },
    label: { face: 'raleway', fill: gold, scale: .8, caps: true, spacing: .2 }, line: { face: 'raleway', fill: lavender },
    invite: { face: 'raleway', fill: lavender }, words: 'serifMedium',
  },
  gothic: {
    title: { face: 'pirata', fill: white, scale: 1.12 }, sign: { face: 'serifMedium', fill: gold }, label: { face: 'raleway', fill: lavender },
    line: { face: 'raleway', fill: white }, invite: { face: 'raleway', fill: gold }, words: 'serifMedium',
  },
};
