import { Home, Search, SquarePen, User, Users } from 'lucide-react';
import { COMMUNITY_CONNECTIONS, PUBLIC_COMPOSE } from './community-navigation';

export const MEMBER_TABS = [
  { label: 'Home', href: '/', Icon: Home, private: false },
  { label: 'Discover', href: '/explore', Icon: Search, private: false },
  { label: 'Post', href: PUBLIC_COMPOSE, Icon: SquarePen, private: true },
  { label: 'Coven', href: COMMUNITY_CONNECTIONS, Icon: Users, private: true },
  { label: 'Profile', href: '/account', Icon: User, private: true },
] as const;
export type MobileDestination = typeof MEMBER_TABS[number]['label'];

const belongsTo = (path: string, roots: string[]) => roots.some(root => path === root || path.startsWith(root + '/'));

export function mobileDestination(path: string, search = ''): MobileDestination {
  const params = new URLSearchParams(search);
  if (path === '/login') {
    const redirect = params.get('redirect');
    if (redirect?.startsWith('/') && !redirect.startsWith('//')) {
      const target = new URL(redirect, 'https://spellful.com');
      if (target.pathname !== '/login') return mobileDestination(target.pathname, target.search);
    }
    return 'Profile';
  }
  if (path === '/' && params.get('compose') === '1') return 'Post';
  if (path === '/' || /^\/community\/post\/[^/]+\/?$/.test(path) || (path === '/community' && [null, 'feed', 'following', 'friends'].includes(params.get('view')))) return 'Home';
  if (path === '/community/new') return 'Post';
  if (belongsTo(path, ['/community/discover', '/community/search'])) return 'Discover';
  if (belongsTo(path, ['/community', '/messages', '/circles'])) return 'Coven';
  if (belongsTo(path, ['/account', '/profile', '/u', '/signup', '/plus', '/onboarding', '/command-center',
    '/grimoire', '/dashboard', '/sanctuary', '/reminders', '/dream-journal', '/timeline', '/journal'])) return 'Profile';
  return 'Discover';
}
