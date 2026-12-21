export const PUBLIC_FEED = '/';
export const FOLLOWING_FEED = '/community?view=following';
export type PublishedAudience = 'public' | 'coven' | 'restricted';

export function publishedFeed(audience: PublishedAudience) {
  return audience === 'public' ? PUBLIC_FEED : FOLLOWING_FEED;
}

export const COMMUNITY_FEED = '/community';
export const COMMUNITY_GROUPS = '/community?view=groups';
export const COMMUNITY_UPDATES = '/community?view=updates';
export const COMMUNITY_CONNECTIONS = '/community?view=coven';
export const COMMUNITY_REQUESTS = '/community?view=coven&tab=requests';
export const HOME_FEED = '/?feed=following';
export const HOME_EXPLORE = '/?feed=explore';
// Standalone compose remains available for explicitly addressed forum, quote and reading drafts.
export const SPARK_COMPOSE = '/community/new?kind=spark';
export const PUBLIC_COMPOSE = '/?compose=1';
export const COMMUNITY_FAVORITES = '/community/bookmarks';
