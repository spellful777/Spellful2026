import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import MobileBottomNav from './MobileBottomNav';
import { COMMUNITY_CONNECTIONS, PUBLIC_COMPOSE } from '@/lib/community-navigation';

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: lookup }));
vi.mock('@/hooks/useNotificationCounts', () => ({ useNotificationCounts: () => ({ counts: { total: 0 } }) }));

afterEach(cleanup);

function Location() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

it.each([
  { member: true, destination: COMMUNITY_CONNECTIONS },
  { member: false, destination: '/community' },
])('opens connections for members and the public community for guests (member=$member)', ({ member, destination }) => {
  lookup.mockReturnValue({ session: member ? { user: { id: 'reader' } } : null, isPending: false });
  render(<MemoryRouter initialEntries={['/']}><MobileBottomNav /><Location /></MemoryRouter>);
  const nav = within(screen.getByRole('navigation', { name: 'Mobile bottom navigation' }));
  expect(nav.getAllByRole('link').map(link => link.textContent)).toEqual(['Home', 'Tools', 'Post', 'Coven', 'You']);
  const coven = nav.getByRole('link', { name: 'Coven' });
  const home = nav.getByRole('link', { name: 'Home' });
  fireEvent.click(coven);
  expect(screen.getByText(destination)).toBeInTheDocument();
  expect(coven).toHaveAttribute('aria-current', 'page');
  fireEvent.click(home);
  expect(screen.getByText('/')).toBeInTheDocument();
  expect(home).toHaveAttribute('aria-current', 'page');
});

it.each([true, false])('opens the composer for members and today’s question for guests (signed in: %s)', member => {
  lookup.mockReturnValue({ session: member ? { user: { id: 'reader' } } : null, isPending: false });
  render(<MemoryRouter initialEntries={['/community?view=following']}><MobileBottomNav /><Location /></MemoryRouter>);
  const post = screen.getByRole('link', { name: 'Post' });
  fireEvent.click(post);
  expect(screen.getByText(member ? PUBLIC_COMPOSE : '/community/discuss/daily')).toBeInTheDocument();
  expect(post).toHaveAttribute('aria-current', 'page');
});


it('keeps Home active on a post thread and preserves all five destinations', () => {
  lookup.mockReturnValue({ session: null, isPending: false });
  render(<MemoryRouter initialEntries={['/community/post/24']}><MobileBottomNav /></MemoryRouter>);
  const nav = within(screen.getByRole('navigation', { name: 'Mobile bottom navigation' }));
  expect(nav.getAllByRole('link').map(link => link.textContent)).toEqual(['Home', 'Tools', 'Post', 'Coven', 'You']);
  expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
});
