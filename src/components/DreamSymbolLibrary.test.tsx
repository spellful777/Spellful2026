import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import DreamSymbolLibrary from './DreamSymbolLibrary';
import { dreamSymbols, findSymbols } from '@/lib/dream-symbols';
import notes from '@/lib/dream-symbols/cultural-notes.json';

afterEach(cleanup);

it('keeps every symbol reachable and every cultural note attached to a real entry and source', () => {
  const names = new Set(dreamSymbols.map(symbol => symbol.name));
  expect(new Set(dreamSymbols.map(symbol => symbol.slug)).size).toBe(dreamSymbols.length);
  expect(dreamSymbols.length).toBeGreaterThan(400);
  for (const symbol of dreamSymbols) {
    expect(symbol.reflection.trim().length).toBeGreaterThan(30);
    expect(symbol.prompt).toMatch(/\?$/);
  }
  for (const note of notes) {
    expect(note.symbols.length).toBeGreaterThan(0);
    expect(note.symbols.every(name => names.has(name))).toBe(true);
    expect(new URL(note.url).protocol).toBe('https:');
    expect(note.sourceTitle.trim()).toBeTruthy();
  }
});

it('ranks a name or familiar phrase before incidental mentions and handles accents', () => {
  expect(findSymbols('dream of a snake', '', '')[0].name).toBe('Snake');
  expect(findSymbols('losing teeth', '', '')[0].name).toBe('Teeth Falling Out');
  expect(findSymbols('dead mother', '', '')[0].name).toBe('Visit from Someone Who Died');
  expect(findSymbols('Maori', '', '')).toEqual(findSymbols('Māori', '', ''));
  expect(findSymbols('Maori', '', '').length).toBeGreaterThan(1);
});

it('browses in batches, combines filters, opens readings and clears an empty search', () => {
  const { container } = render(<MemoryRouter><DreamSymbolLibrary inJournal /></MemoryRouter>);
  expect(container.querySelectorAll('summary')).toHaveLength(20);
  fireEvent.click(screen.getByRole('button', { name: 'Show 20 more symbols' }));
  expect(container.querySelectorAll('summary')).toHaveLength(40);
  const search = screen.getByRole('searchbox', { name: 'Search dream symbols' });
  fireEvent.change(search, { target: { value: 'spider' } });
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Animals' } });
  fireEvent.change(screen.getByLabelText('Cultural tradition'), { target: { value: 'Diné weaving, Arizona' } });
  expect(screen.getByRole('status')).toHaveTextContent('1 symbol');
  const card = container.querySelector('details')!;
  fireEvent.click(card.querySelector('summary')!);
  expect(card.open).toBe(true);
  expect(screen.getByText('Journal prompt')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Open full entry for Spider' })).toHaveAttribute('href', '/dream-symbols/spider');
  fireEvent.change(search, { target: { value: 'zz-no-such-symbol' } });
  expect(screen.getByText(/No matching symbols/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(search).toHaveValue('');
  expect(container.querySelectorAll('summary')).toHaveLength(20);
});
