import { Home, Search, SquarePen, User, Users } from 'lucide-react';
import { COMMUNITY_CONNECTIONS, COMMUNITY_FEED, PUBLIC_COMPOSE } from './community-navigation';
import { joinPath } from './join-path';

/** Guests answer today’s question first. They only join once they have something to say. */
export const GUEST_POST = '/community/discuss/daily';

export const MEMBER_TABS = [
  { label: 'Home', href: '/', guest: '/', Icon: Home },
  { label: 'Tools', href: '/explore', guest: '/explore', Icon: Search },
  { label: 'Post', href: PUBLIC_COMPOSE, guest: GUEST_POST, Icon: SquarePen },
  { label: 'Coven', href: COMMUNITY_CONNECTIONS, guest: COMMUNITY_FEED, Icon: Users },
  { label: 'You', href: '/account', guest: joinPath(null, 'tab'), Icon: User },
] as const;
export type MobileDestination = typeof MEMBER_TABS[number]['label'];

const belongsTo = (path: string, roots: string[]) => roots.some(root => path === root || path.startsWith(root + '/'));

export function mobileDestination(path: string, search = '', member = true): MobileDestination {
  const params = new URLSearchParams(search);
  if (path === '/login') {
    const redirect = params.get('redirect');
    if (redirect?.startsWith('/') && !redirect.startsWith('//')) {
      const target = new URL(redirect, 'https://spellful.com');
      if (target.pathname !== '/login') return mobileDestination(target.pathname, target.search, member);
    }
    return 'You';
  }
  if (!member && path === '/community') return 'Coven';
  if (!member && path === GUEST_POST) return 'Post';
  if (path === '/' && params.get('compose') === '1') return 'Post';
  if (path === '/' || /^\/community\/post\/[^/]+\/?$/.test(path) || (path === '/community' && [null, 'feed', 'following', 'friends'].includes(params.get('view')))) return 'Home';
  if (path === '/community/new') return 'Post';
  if (belongsTo(path, ['/community/discover', '/community/search'])) return 'Tools';
  if (belongsTo(path, ['/community', '/messages', '/circles'])) return 'Coven';
  if (belongsTo(path, ['/account', '/profile', '/u', '/signup', '/plus', '/onboarding', '/command-center',
    '/grimoire', '/dashboard', '/sanctuary', '/reminders', '/dream-journal', '/timeline', '/journal'])) return 'You';
  return 'Tools';
}
