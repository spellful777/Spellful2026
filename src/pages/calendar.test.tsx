import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import CalendarPage from './calendar';

vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: null }) }));
vi.mock('@/components/ResourceFeedShare', () => ({ ResourceFeedShare: () => null }));

afterEach(cleanup);
const calendar = <HelmetProvider><MemoryRouter><CalendarPage /></MemoryRouter></HelmetProvider>;

it('waits for the local time zone before choosing the visitor’s calendar day', () => {
  const markup = renderToString(calendar);
  expect(markup).toContain('Loading your calendar');
  expect(markup).not.toContain('Upcoming This Month');
  const container = document.createElement('div');
  container.innerHTML = markup;
  document.body.appendChild(container);
  const recover = vi.fn();
  render(calendar, { container, hydrate: true, onRecoverableError: recover });
  const localDay = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  expect(screen.getByText(localDay)).toBeVisible();
  expect(recover).not.toHaveBeenCalled();
});

it('moves forward and back through the local calendar months', () => {
  render(calendar);
  const current = screen.getByRole('heading', { level: 2 }).textContent;
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
  expect(screen.getByRole('heading', { level: 2 }).textContent).not.toEqual(current);
  fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
  expect(screen.getByRole('heading', { level: 2 }).textContent).toEqual(current);
});
