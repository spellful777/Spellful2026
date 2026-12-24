import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import MemberWalkthrough from './MemberWalkthrough';

vi.mock('./SolarReturnModal', () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Path() {
  const location = useLocation();
  return <output>{location.pathname + location.search}</output>;
}

function renderTour(pending: boolean, path = '/explore') {
  return render(<MemoryRouter initialEntries={[path]}>
    <MemberWalkthrough memberId="member-one" pending={pending} />
    <Path />
  </MemoryRouter>);
}

it('takes a new member through all five stops and preserves their sign-in destination', async () => {
  const save = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', save);
  renderTour(true);
  expect(screen.getByText('Hexley')).toBeInTheDocument();
  const stops = ['Home', 'Tools', 'Post', 'Coven', 'You'];
  for (const label of stops) {
    expect(screen.getByRole('button', { name: 'Tour ' + label })).toHaveAttribute('aria-current', 'step');
    if (label === 'Coven') {
      expect(screen.getByText(/@spellbot or @spellful/)).toBeInTheDocument();
      expect(screen.getByText(/@spellbot where can I learn tarot/)).toBeInTheDocument();
      expect(screen.getByText(/@spellbot report this/)).toBeInTheDocument();
    }
    if (label !== 'You') fireEvent.click(screen.getByText('Next'));
  }
  fireEvent.click(screen.getByText('Finish tour'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(save).toHaveBeenCalledOnce();
  expect(JSON.parse(save.mock.calls[0][1].body)).toEqual({ memberId: 'member-one' });
  expect(screen.getByText('/explore')).toBeInTheDocument();
});

it('opens the saved interest settings directly from the discovery step', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok:true}));
  renderTour(true, '/');
  fireEvent.click(screen.getByRole('button', { name: 'Tour Tools' }));
  fireEvent.click(screen.getByRole('button', { name: 'Choose interests' }));
  await screen.findByText('/community/discover?settings=interests');
});

it('leaves existing members alone and supports on-demand replay', async () => {
  const save = vi.fn();
  vi.stubGlobal('fetch', save);
  renderTour(false);
  expect(screen.queryByRole('dialog')).toBeNull();
  cleanup();
  renderTour(false, '/account?from=profile&tour=welcome');
  fireEvent.click(screen.getByRole('button', { name: 'Tour Coven' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText('Share your first Spark')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByText('/account?from=profile')).toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

it('can retry a failed save and open the live Coven destination', async () => {
  const save = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', save);
  renderTour(true);
  fireEvent.click(screen.getByText('Skip tour'));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Tour You' }));
  fireEvent.click(screen.getByText('Visit Coven'));
  await screen.findByText('/community?view=coven');
  expect(save).toHaveBeenCalledTimes(2);
});

it('waits until a new member leaves the post they joined from', () => {
  render(<MemoryRouter initialEntries={['/community/post/7']}>
    <MemberWalkthrough memberId="member-one" pending />
    <Link to="/">Home feed</Link>
  </MemoryRouter>);
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByText('Home feed'));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it.each(['/tarot', '/birth-chart', '/spells/black-salt', '/community/post/4'])('waits while a new member is on %s', path => {
  renderTour(true, path);
  expect(screen.queryByText('Hexley')).toBeNull();
});
