export const quickReactions = [
  { key: 'felt', emoji: '🌙', label: 'Felt this' },
  { key: 'space', emoji: '🕯️', label: 'Holding space' },
  { key: 'same', emoji: '✨', label: 'Same' },
] as const;
export type QuickReaction = typeof quickReactions[number]['key'];
export const isQuickReaction = (value: unknown): value is QuickReaction => quickReactions.some(item => item.key === value);
/** Small numbers read as an empty room, so guests and members only see totals from here up. */
export const VISIBLE_COUNT = 5;
