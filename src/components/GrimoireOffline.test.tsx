import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { guideStorageKey } from '@/lib/offline-guides';
import { GrimoireOffline } from './GrimoireOffline';

vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: () => null }));
vi.mock('@/lib/sensory', () => ({ feel: vi.fn() }));

function openGuides() {
  return render(<MemoryRouter><GrimoireOffline /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem(guideStorageKey);
});

it('saves, reads, removes and clears public guides offline with no API calls', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const first = openGuides();
  click('Save Major Arcana offline');
  first.unmount();
  openGuides();
  fireEvent.click(screen.getByText('Major Arcana'));
  fireEvent.click(screen.getByText('The Fool'));
  expect(screen.getByText(/New beginnings, unlimited potential/)).toBeVisible();
  click('Remove Major Arcana');
  expect(localStorage.getItem(guideStorageKey)).toBeNull();
  click('Save Tarot spreads offline');
  fireEvent.click(screen.getByText('Tarot spreads'));
  expect(screen.getByText('Daily Card')).toBeVisible();
  click('Turn off and clear offline guides');
  click('Clear all');
  expect(localStorage.getItem(guideStorageKey)).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
