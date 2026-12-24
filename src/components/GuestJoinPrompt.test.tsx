import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { GuestJoinPrompt } from './GuestJoinPrompt';

const auth = vi.hoisted(() => ({ value: { session: null as unknown, isPending: false } }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => auth.value }));
afterEach(cleanup);
const show = () => render(<MemoryRouter><GuestJoinPrompt heading="Meet others" body="Join in." /></MemoryRouter>);

it('invites visitors and brings them to the community after sign-up', () => {
  auth.value = { session: null, isPending: false };
  show();
  expect(screen.getByRole('link', { name: 'Join free' })).toHaveAttribute('href', '/signup?redirect=%2Fcommunity');
});
it.each([{ session: { user: { id: '1' } }, isPending: false }, { session: null, isPending: true }])('stays out of the way of members', value => {
  auth.value = value;
  expect(show().container).toBeEmptyDOMElement();
});
