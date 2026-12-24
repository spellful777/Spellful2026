/** Members land on their own page at `/`, so the public timeline has its own address. */
export const PUBLIC_FEED = '/?view=public';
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

/** The public front door, including links with campaign parameters. Explicit
 * legacy feed, view, filter and composer URLs retain their community behavior. */
export function isWelcomeHome(pathname: string, search = '') {
  if (pathname !== '/') return false;
  const params = new URLSearchParams(search);
  const feed = params.get('feed');
  return params.get('compose') !== '1' && feed !== 'following' && feed !== 'explore'
    && !params.has('view') && !params.has('filter');
}
