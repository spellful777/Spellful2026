import { BookOpen, Home, Search, User, Users } from 'lucide-react';

export type MobileDestination = 'Explore' | 'Coven' | 'Home' | 'Grimoire' | 'You';
const belongsTo = (path: string, roots: string[]) => roots.some(root => path === root || path.startsWith(root + '/'));

export function mobileDestination(path: string, search = ''): MobileDestination {
  const params = new URLSearchParams(search);
  if (path === '/') {
    const feed = params.get('feed');
    return feed === 'following' || feed === 'explore' ? 'Coven' : 'Home';
  }
  if (path === '/login') {
    const redirect = params.get('redirect');
    if (redirect?.startsWith('/') && !redirect.startsWith('//')) {
      const target = new URL(redirect, 'https://spellful.com');
      if (target.pathname !== '/login') return mobileDestination(target.pathname, target.search);
    }
    return 'You';
  }
  if (belongsTo(path, ['/community/discover', '/community/search'])) return 'Explore';
  if (belongsTo(path, ['/community', '/messages'])) return 'Coven';
  if (belongsTo(path, ['/grimoire', '/dashboard', '/sanctuary', '/reminders', '/dream-journal', '/timeline', '/journal'])) return 'Grimoire';
  if (belongsTo(path, ['/account', '/profile', '/u', '/signup', '/plus', '/onboarding'])) return 'You';
  return 'Explore';
}

export const MEMBER_TABS = [
  { label: 'Home', href: '/', Icon: Home, private: false },
  { label: 'Explore', href: '/explore', Icon: Search, private: false },
  { label: 'Coven', href: '/community', Icon: Users, private: false },
  { label: 'Grimoire', href: '/grimoire', Icon: BookOpen, private: true },
  { label: 'You', href: '/account', Icon: User, private: true },
] satisfies { label: MobileDestination; href: string; Icon: typeof Home; private: boolean }[];
