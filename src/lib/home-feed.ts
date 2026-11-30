export const homeFeedViews = {
  following: { label: 'Following', description: 'Posts from people you follow, newest first.' },
  discover: { label: 'Discover', description: 'Posts from people you don’t follow. Questions from the past two weeks with fewer than three replies come first, then other recent posts with fewer than three replies. Newer posts come first within each group.' },
  trending: { label: 'Trending', description: 'Posts from the past seven days with at least one like or reply. Each like counts once and each reply counts twice. Newer posts break ties.' },
} as const;

export type HomeFeedView = keyof typeof homeFeedViews;
export const feedViewOptions = Object.keys(homeFeedViews) as HomeFeedView[];
export function isHomeFeedView(value: unknown): value is HomeFeedView {
  return typeof value === 'string' && Object.hasOwn(homeFeedViews, value);
}
