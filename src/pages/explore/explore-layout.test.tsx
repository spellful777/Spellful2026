import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import ExplorePage from './index';

const auth = vi.hoisted(() => ({ viewer: 'member-a', pending: false }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({
  session: { user: { id: auth.viewer } }, isPending: auth.pending,
}) }));
vi.mock('@/components/ExploreSocial', () => ({ default: () => <section aria-label="Community discovery" /> }));
vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: () => null }));

function mount() { return <MemoryRouter><ExplorePage /></MemoryRouter>; }
beforeEach(() => { localStorage.clear(); auth.viewer = 'member-a'; auth.pending = false; });
afterEach(cleanup);

describe('Explore discovery landing', () => {
  it('puts the title and search ahead of community discovery and exposes six category cards', () => {
    render(mount());
    const search = screen.getByRole('searchbox', { name: 'Search Spellful' });
    expect(search.compareDocumentPosition(screen.getByRole('region', { name: 'Community discovery' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const craft = within(screen.getByRole('region', { name: 'Explore the Craft' }));
    expect(craft.getAllByRole('button')).toHaveLength(5);
    expect(craft.getByRole('link', { name: /Resources/ })).toHaveAttribute('href', '/resources');
    expect(craft.queryByRole('link', { name: /^Tarot / })).not.toBeInTheDocument();
  });

  it('opens a category in its row, preserves destinations and collapses the previous group', () => {
    render(mount());
    const divination = screen.getByRole('button', { name: /Divination/ });
    fireEvent.click(divination);
    expect(divination).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /^Tarot 78-card/ })).toHaveAttribute('href', '/tarot');
    expect(screen.getByRole('link', { name: /^Runes Elder/ })).toHaveAttribute('href', '/runes');
    const moon = screen.getByRole('button', { name: /Moon & Sky/ });
    fireEvent.click(moon);
    expect(divination).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: /^Horoscope Daily/ })).toHaveAttribute('href', '/horoscope');
    expect(screen.getByRole('link', { name: /^Birth Chart Natal/ })).toHaveAttribute('href', '/birth-chart');
    fireEvent.click(moon);
    expect(moon).toHaveAttribute('aria-expanded', 'false');
  });

  it('provides three guided entry points and hides them while searching', () => {
    render(mount());
    const start = within(screen.getByRole('region', {name: 'New to Spellful? Start here'}));
    expect(start.getAllByRole('link')).toHaveLength(3);
    expect(start.getByRole('link', {name: 'First reading'})).toHaveAttribute('href','/learn/tarot/first-reading');
    expect(start.getByRole('link', {name: 'Weekly ritual'})).toHaveAttribute('href','/circles?view=practice');
    expect(start.getByRole('link', {name: 'Find your Coven'})).toHaveAttribute('href','/community/discover');
    fireEvent.change(screen.getByRole('searchbox'), {target: {value: 'tarot'}});
    expect(screen.queryByRole('region', {name: 'New to Spellful? Start here'})).not.toBeInTheDocument();
  });

  it('leads with the six main tools, ahead of anything social', () => {
    render(mount());
    const tools = screen.getByRole('region', { name: 'Popular tools' });
    expect(within(tools).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/tarot', '/birth-chart', '/horoscope', '/moon-calendar', '/spells', '/herbs']);
    for (const name of ['Community discovery', 'New to Spellful? Start here'])
      expect(tools.compareDocumentPosition(screen.getByRole('region', { name })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps search and the daily folklore destination functional', () => {
    render(mount());
    expect(within(screen.getByRole('region', { name: 'Folklore of the day' })).getByRole('link')).toHaveAttribute('href', expect.stringContaining('/folklore/'));
    const search = screen.getByRole('searchbox', { name: 'Search Spellful' });
    fireEvent.change(search, { target: { value: 'numerology' } });
    expect(screen.getByRole('link', { name: /Numerology Life path/ })).toHaveAttribute('href', '/numerology');
    expect(screen.queryByRole('region', { name: 'Explore the Craft' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('region', { name: 'Explore the Craft' })).toBeInTheDocument();
  });

  it('keeps shortcuts account-scoped and does not show a previous viewer history', () => {
    localStorage.setItem('spellful_explore_recent:member:member-a', JSON.stringify(['/herbs']));
    const view = render(mount());
    expect(screen.getByRole('heading', { name: 'Continue your journey' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Herbs & Crystals' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Popular tools' })).toBeInTheDocument();
    auth.viewer = 'member-b';
    view.rerender(mount());
    expect(screen.queryByRole('heading', { name: 'Continue your journey' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Herbs & Crystals' })).not.toBeInTheDocument();
  });
});
