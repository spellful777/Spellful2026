import { renderToString } from 'react-dom/server';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import { DEFAULT_AVATARS } from '@/lib/default-avatars';

const auth = vi.hoisted(() => ({
  session: { user: { id: 'member', name: 'Luna', email: 'luna@example.test', username: 'luna', image: '/hat.png', bio: 'Saved bio', location: 'Saved town' } },
  refetch: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: auth.session, isPending: false, refetch: auth.refetch }),
  signOut: vi.fn(), authClient: {},
}));
vi.mock('@/lib/use-plus-entitlement', () => ({
  useEntitlement: () => ({ data: { isPlus: false }, isLoading: false, canExplorePlus: true, refetch: vi.fn() }),
}));
vi.mock('@/lib/native-api', () => ({ uploadedMediaUrl: (url: string) => url }));
vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: ({ children }: { children: ReactNode }) => children }));

import AccountPage from './account';

beforeEach(() => {
  auth.session = { user: { id: 'member', name: 'Luna', email: 'luna@example.test', username: 'luna', image: '/hat.png', bio: 'Saved bio', location: 'Saved town' } };
  auth.refetch.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each(['custom photo', 'default avatar'])('preserves unsaved fields through a %s session refresh', async kind => {
  const uploaded = kind === 'custom photo' ? '/airo-assets/uploads/avatars/saved.jpg' : DEFAULT_AVATARS[1].src;
  const fetcher = vi.fn(async (url: string) => {
    if (url.startsWith('/api/account/avatar')) return Response.json({ url: uploaded });
    return Response.json({ applications: [], categories: [], badges: [], accountType: 'community_member' });
  });
  vi.stubGlobal('fetch', fetcher);
  const page = () => <MemoryRouter><AccountPage /></MemoryRouter>;
  const view = render(page());
  const bio = await screen.findByDisplayValue('Saved bio');
  const name = screen.getByLabelText('Name');
  const location = screen.getByPlaceholderText('City, Country (optional)');
  fireEvent.change(name, { target: { value: 'My unsaved name' } });
  fireEvent.change(bio, { target: { value: 'My unsaved bio' } });
  fireEvent.change(location, { target: { value: 'My unsaved town' } });

  if (kind === 'custom photo') {
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeEnabled();
    expect(screen.queryByRole('link', { name: 'Explore Plus' })).not.toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText('Select a profile photo from your device'), new File(['photo'], 'portrait.jpg', { type: 'image/jpeg' }));
  } else {
    fireEvent.click(screen.getByRole('button', { name: `${DEFAULT_AVATARS[1].label} witch hat` }));
  }
  await waitFor(() => expect(auth.refetch).toHaveBeenCalledOnce());

  // The pending lookup may re-emit an older session before the updated image.
  auth.session = { ...auth.session, user: { ...auth.session.user } };
  view.rerender(page());
  expect(name).toHaveValue('My unsaved name');
  expect(bio).toHaveValue('My unsaved bio');
  expect(location).toHaveValue('My unsaved town');

  auth.session = { ...auth.session, user: { ...auth.session.user, image: uploaded } };
  view.rerender(page());
  expect(name).toHaveValue('My unsaved name');
  expect(bio).toHaveValue('My unsaved bio');
  expect(location).toHaveValue('My unsaved town');
  expect(screen.getByRole('img', { name: "Luna's profile photo" })).toHaveAttribute('src', uploaded);
});


it('renders the profile shortcuts without browser storage on a direct page load', () => {
  vi.stubGlobal('localStorage', undefined);
  const html = renderToString(<MemoryRouter initialEntries={['/account']}><AccountPage /></MemoryRouter>);
  for (const url of ['/command-center', '/horoscope', '/grimoire', '/u/~member']) {
    expect(html).toContain('href="' + url + '"');
  }
});

it('applies accessibility choices even if storage is restricted', async () => {
  vi.stubGlobal('localStorage', {
    getItem() { throw new DOMException('Unavailable', 'SecurityError'); },
    setItem() { throw new DOMException('Unavailable', 'SecurityError'); },
  });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ applications: [], categories: [], badges: [] })));
  render(<MemoryRouter><AccountPage /></MemoryRouter>);
  await userEvent.click(screen.getByRole('tab', { name: 'Accessibility' }));
  const option = await screen.findByRole('button', { name: /^Larger$/i });
  await userEvent.click(option);
  expect(document.documentElement).toHaveClass('font-size-larger');
  document.documentElement.classList.remove('font-size-larger');
});

it('organizes account actions into their tabs and keeps practice links collapsed at the bottom', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ applications: [], categories: [], badges: [], accountType: 'community_member', blocks: [] })));
  const { container } = render(<MemoryRouter><AccountPage /></MemoryRouter>);

  expect(screen.getByRole('heading', { level: 1, name: 'Luna' })).toBeInTheDocument();
  expect(screen.getByText('Account & Settings')).toBeInTheDocument();
  expect(container.querySelector('header img')).toHaveAttribute('src', '/hat.png');
  expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument();
  expect(container.querySelector('header')?.nextElementSibling?.firstElementChild).toBe(screen.getByRole('tablist', { name: 'Account settings' }));

  const profile = screen.getByRole('tabpanel', { name: 'Profile' });
  expect(within(profile).getByRole('link', { name: 'View my profile' })).toHaveAttribute('href', '/u/luna');
  expect(within(profile).getByRole('link', { name: 'Customize Profile' })).toHaveAttribute('href', '/account/profile');
  expect(screen.queryByRole('link', { name: /delete account/i })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('tab', { name: 'Security' }));
  const security = screen.getByRole('tabpanel', { name: 'Security' });
  expect(within(security).getByRole('link', { name: /delete account/i })).toHaveAttribute('href', '/account/security?manage=deletion');
  expect(security.lastElementChild).toHaveAttribute('aria-label', 'Account deletion');
  expect(screen.queryByRole('link', { name: 'Customize Profile' })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('tab', { name: 'Privacy' }));
  const privacy = screen.getByRole('tabpanel', { name: 'Privacy' });
  expect(within(privacy).getByRole('heading', { name: 'Restricted Members' })).toBeInTheDocument();
  expect(container.querySelector('#restricted-members')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /delete account/i })).not.toBeInTheDocument();

  const quickLinks = screen.getByText('Quick links').closest('details')!;
  expect(quickLinks).not.toHaveAttribute('open');
  await userEvent.click(screen.getByText('Quick links'));
  expect(quickLinks).toHaveAttribute('open');
  expect(within(quickLinks).getByRole('link', { name: 'My Grimoire' })).toHaveAttribute('href', '/grimoire');
  const tour = screen.getByRole('link', { name: 'Take the Spellful tour' });
  expect(tour).toHaveAttribute('href', '/account?tour=welcome');
  expect(quickLinks.nextElementSibling).toBe(tour);
  expect(tour.nextElementSibling).toBeNull();
});
