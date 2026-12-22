import type { CSSProperties } from 'react';

// Profile palettes are scoped to the profile (never the site navigation).
// Stored theme/layout IDs remain compatible with existing member accounts.
type Palette = { background: string; card: string; muted: string; border: string; text: string; subtle: string; accent: string; secondary: string };

export const PROFILE_PALETTES = {
  '':          { background: '#100d20', card: '#201a35', muted: '#19142c', border: '#493b66', text: '#f6f0fa', subtle: '#bdb2d1', accent: '#e6be70', secondary: '#c9b0eb' },
  celestial:  { background: '#160d2c', card: '#281a45', muted: '#201337', border: '#5d4588', text: '#f5efff', subtle: '#c9b6e6', accent: '#c8a9f5', secondary: '#a6baf3' },
  forest:     { background: '#0d1b13', card: '#192c20', muted: '#142419', border: '#3b5940', text: '#edf5e8', subtle: '#b5cab4', accent: '#a9d18a', secondary: '#d5c08a' },
  lunar:      { background: '#101722', card: '#202b3a', muted: '#192331', border: '#45576c', text: '#f1f5fc', subtle: '#b9c7d9', accent: '#d2ddeb', secondary: '#a6bbdf' },
  gothic:     { background: '#101010', card: '#1f1f1f', muted: '#171717', border: '#484848', text: '#f2f2f2', subtle: '#bdbdbd', accent: '#d8d8d8', secondary: '#a9a9a9' },
  cottage:    { background: '#1d1b11', card: '#302d1d', muted: '#262419', border: '#635b3d', text: '#f9f1db', subtle: '#d2c6a6', accent: '#c6d39a', secondary: '#e5bf89' },
  crystal:    { background: '#21152a', card: '#38253e', muted: '#2c1d33', border: '#71536d', text: '#fff1e8', subtle: '#dec5d9', accent: '#f2cd8b', secondary: '#e7b9d6' },
} as const satisfies Record<string, Palette>;

const CUSTOM_ACCENTS = {
  lavender: '#c8a9f5', rose: '#efa9c5', sage: '#a9d18a', sky: '#a8c8ff',
  ember: '#f3b872', violet: '#c3a2ff', moon: '#d2ddeb',
} as const;

function own<T extends object>(obj: T, key: string | null | undefined): key is Extract<keyof T, string> {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
}

// Tailwind/shadcn consume HSL channels, not full CSS colors.
function channels(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const h = d === 0 ? 0 : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return [h, s * 100, l * 100].map(n => n.toFixed(2)).map((n, i) => i ? n + '%' : n).join(' ');
}

export function profileAppearance(themeValue?: string | null, accentValue?: string | null, layoutValue?: string | null) {
  const theme = own(PROFILE_PALETTES, themeValue) ? themeValue : '';
  const palette = PROFILE_PALETTES[theme];
  // Gold is the original stored default for all profiles. Treat it as
  // "Theme default" so legacy accounts actually get their chosen theme.
  // Explicit non-default accent choices still override action highlights.
  const accent = own(CUSTOM_ACCENTS, accentValue) ? CUSTOM_ACCENTS[accentValue] : palette.accent;
  const layout = layoutValue === 'compact' || layoutValue === 'immersive' ? layoutValue : 'classic';
  const values = {
    '--profile-bg': palette.background,
    '--profile-accent': accent,
    '--profile-theme-accent': palette.accent,
    '--background': channels(palette.background),
    '--foreground': channels(palette.text),
    '--card': channels(palette.card),
    '--card-foreground': channels(palette.text),
    '--popover': channels(palette.card),
    '--popover-foreground': channels(palette.text),
    '--muted': channels(palette.muted),
    '--muted-foreground': channels(palette.subtle),
    '--border': channels(palette.border),
    '--input': channels(palette.border),
    '--ring': channels(accent),
    '--primary': channels(accent),
    '--primary-foreground': '0 0% 7%',
    '--accent': channels(palette.accent),
    '--accent-foreground': '0 0% 7%',
    '--secondary': channels(palette.secondary),
    '--secondary-foreground': '0 0% 7%',
  };
  return { theme, layout, accent, palette, style: values as CSSProperties };
}
