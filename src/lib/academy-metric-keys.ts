export const academySearchTopics = ['tarot', 'astrology', 'moon', 'dream', 'numerology', 'witchcraft', 'herb', 'crystal', 'rune', 'history', 'other'] as const;
export const academySampleEvents = ['sample-start', 'sample-save'] as const;

export const homepageEvents = ['home-view', 'home-signup-click', 'home-signup-verified', 'home-plus-click'] as const;

export const funnelTools = ['tarot', 'chart', 'library'] as const;
const funnelSources = ['tiktok', 'instagram', 'other'] as const;
export type FunnelTool = typeof funnelTools[number];
type FunnelSource = typeof funnelSources[number];
export type FunnelMetric = `visit-${FunnelSource}` | `tool-${FunnelTool | 'any'}-${FunnelSource}` | `signup-${FunnelTool | 'none'}-${FunnelSource}`;
export const funnelEvents: readonly FunnelMetric[] = funnelSources.flatMap(source => [
  `visit-${source}` as const,
  ...(['any', ...funnelTools] as const).map(tool => `tool-${tool}-${source}` as const),
  ...(['none', ...funnelTools] as const).map(tool => `signup-${tool}-${source}` as const),
]);
