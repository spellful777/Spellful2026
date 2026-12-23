/** Shared catalogue of free illustrated avatar frames. The keys are persisted as-is. */
export const ARTWORK_FRAME_DEFS = [
  { key: 'lunar_cycle', label: 'Lunar Cycle' },
  { key: 'solar_eclipse', label: 'Solar Eclipse' },
  { key: 'coven_aura', label: 'Coven Aura' },
  { key: 'golden_solstice', label: 'Golden Solstice' },
  { key: 'astral_orbit', label: 'Astral Orbit' },
  { key: 'wildwood_bramble', label: 'Wildwood Bramble' },
  { key: 'ember_flame', label: 'Ember Flame' },
  { key: 'cosmic_prism', label: 'Cosmic Prism' },
] as const;

export type ArtworkFrameKey = typeof ARTWORK_FRAME_DEFS[number]['key'];
export const ARTWORK_AVATAR_APERTURE = '74.0234375%'; // 758 / 1024, rendered inside the existing avatar slot.
export function artworkFrameSrc(key: ArtworkFrameKey) {
  return `/assets/avatar-frames/${key}.webp`;
}
