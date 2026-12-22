import { describe, expect, it } from 'vitest';
import { profileAppearance, PROFILE_PALETTES } from './profile-appearance';

function luminance(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const l = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l[0] + 0.05) / (l[1] + 0.05);
}

describe('saved profile appearance', () => {
  const themes = Object.keys(PROFILE_PALETTES);
  const layouts = ['compact', 'classic', 'immersive'];
  it('has seven distinct palettes with separate backgrounds, cards and accents', () => {
    expect(themes).toHaveLength(7);
    for (const key of ['background', 'card', 'accent'] as const) {
      expect(new Set(Object.values(PROFILE_PALETTES).map(p => p[key])).size).toBe(7);
    }
  });
  it.each(themes)('uses the selected theme %s with the legacy gold default and every layout', theme => {
    for (const layout of layouts) {
      const look = profileAppearance(theme, 'gold', layout);
      expect(look.theme).toBe(theme);
      expect(look.layout).toBe(layout);
      expect(look.accent).toBe(look.palette.accent);
      expect(look.style).toHaveProperty('--profile-bg', look.palette.background);
      expect(look.style).toHaveProperty('--profile-accent', look.accent);
      expect(contrast(look.palette.text, look.palette.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(look.palette.subtle, look.palette.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(look.palette.accent, '#121212')).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('keeps explicit custom accents while retaining the theme palette', () => {
    const look = profileAppearance('forest', 'rose', 'immersive');
    expect(look.accent).toBe('#efa9c5');
    expect(look.palette).toBe(PROFILE_PALETTES.forest);
    expect(look.style).toHaveProperty('--profile-theme-accent', PROFILE_PALETTES.forest.accent);
  });
  it('falls back safely for new profiles and obsolete or invalid values', () => {
    expect(profileAppearance()).toEqual(profileAppearance('', 'gold', 'classic'));
    expect(profileAppearance('constructor', '__proto__', 'unknown')).toEqual(profileAppearance());
  });
});
