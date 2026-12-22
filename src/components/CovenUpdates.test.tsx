import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import CovenUpdates from './CovenUpdates';
import { connectionReading, type CovenUpdate } from '@/lib/coven-reading';
const payload: CovenUpdate = { day: '2026-12-08', participating: true, answers: [], question: 'Trade a song?',
  connection: { username: 'jules', canMessage: true, reading: connectionReading({ kind: 'sign', sign: 'Pisces' }, { kind: 'sign', sign: 'Virgo' }, 0) } };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('flips in place, keeps the toggle focused, and returns to the same reading', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json(payload)));
  render(<MemoryRouter><CovenUpdates /></MemoryRouter>);
  const button = await screen.findByRole('button', { name: 'Why?' });
  button.focus(); fireEvent.click(button);
  expect(await screen.findByRole('heading', { name: 'Why this reading?' })).toBeVisible();
  expect(document.activeElement).toBe(button);
  fireEvent.click(screen.getByRole('button', { name: 'Back to reading' }));
  expect(screen.getByRole('button', { name: 'Why?' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('heading', { name: 'Why this reading?' })).toBeNull();
});
it('rechecks before revealing the back and removes a revoked reading', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(payload)).mockResolvedValueOnce(Response.json({ ...payload, connection: null })));
  render(<MemoryRouter><CovenUpdates /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Why?' }));
  await waitFor(() => expect(screen.getByText('Hexley asks')).toBeVisible());
  expect(screen.queryByText(/jules/i)).toBeNull();
});
it('publishes a daily answer through the existing Spark flow with Coven audience', async () => {
  const empty = { ...payload, connection: null };
  const network = vi.fn().mockResolvedValueOnce(Response.json(empty)).mockResolvedValueOnce(Response.json({ id: 42 }))
    .mockResolvedValueOnce(Response.json({ ...empty, answers: [{ postId: 42, username: 'demo', answer: 'A song' }] }));
  vi.stubGlobal('fetch', network);
  render(<MemoryRouter><CovenUpdates /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Answer with your Coven' }));
  fireEvent.change(screen.getByLabelText('Your answer · Coven only'), { target: { value: 'A song' } });
  fireEvent.click(screen.getByRole('button', { name: 'Share with Coven' }));
  expect(await screen.findByRole('link', { name: /demo.*A song/ })).toHaveAttribute('href', '/community/post/42');
  const options = network.mock.calls[1][1];
  expect(JSON.parse(options.body)).toMatchObject({ audience: 'coven', body: 'A song', covenAnswerDay: empty.day });
});
