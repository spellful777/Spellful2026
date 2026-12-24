import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import HerbsPage from './herbs';

const herb = { id: 1, name: 'Rosemary', category: 'Herb', spellTypes: 'protection' };
const candle = { id: 1, color: 'Gold', hex: '#d4ad64', spellTypes: 'protection' };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function openGuide() {
  const request = vi.fn(async (path: string) => {
    const results = path.startsWith('/api/candles') ? [candle] : [herb];
    return Response.json({ results, total: results.length, categories: ['Herb'] });
  });
  vi.stubGlobal('fetch', request);
  render(<HelmetProvider><RouterProvider router={createMemoryRouter([{ path: '*', element: <HerbsPage /> }])} /></HelmetProvider>);
  return request;
}

it('opens every guide section and sends seasonal selections to the herb directory', async () => {
  const request = openGuide();
  const sections = within(screen.getByRole('navigation', { name: 'Herbal grimoire sections' }));
  expect(sections.getAllByRole('button')).toHaveLength(4);
  fireEvent.click(sections.getByRole('button', { name: /Intention/ }));
  expect(screen.getByRole('heading', { name: 'Correspondence Explorer' })).toBeInTheDocument();
  fireEvent.click(sections.getByRole('button', { name: /Learn/ }));
  fireEvent.click(screen.getByRole('button', { name: /Introduction to Magical Herbalism/ }));
  expect(screen.getByText(/Start with the basics/)).toBeInTheDocument();

  fireEvent.click(sections.getByRole('button', { name: /Directory/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Candle colors' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Gold' } });
  fireEvent.click(sections.getByRole('button', { name: /Seasonal/ }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Rosemary' })[0]);
  expect(screen.getByRole('searchbox', { name: 'Search herbs and ingredients' })).toHaveValue('Rosemary');
  await waitFor(() => expect(request).toHaveBeenCalledWith('/api/herbs?q=Rosemary', expect.anything()));
  fireEvent.click(screen.getByRole('button', { name: 'Candle colors' }));
  expect(screen.getByRole('searchbox')).toHaveValue('Gold');
});

it('retains filters when collapsed, clears them, and opens an ingredient from results', async () => {
  const request = openGuide();
  await screen.findByRole('button', { name: 'Rosemary' });
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Herb' } });
  fireEvent.change(screen.getByLabelText('Spell type'), { target: { value: 'protection' } });
  const filters = screen.getByRole('button', { name: 'Filters (2)' });
  fireEvent.click(filters);
  expect(filters).toHaveAttribute('aria-expanded', 'false');
  await waitFor(() => expect(request).toHaveBeenCalledWith('/api/herbs?category=Herb&spellType=protection', expect.anything()));
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Rosemary' }));
  expect(screen.getByRole('heading', { name: 'Rosemary', level: 2 })).toBeInTheDocument();
  expect(screen.getByRole('button', {name:'Share herb to feed'})).toBeInTheDocument();
});
