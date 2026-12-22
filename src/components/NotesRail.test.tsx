import { act, configure, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import NotesRail from './NotesRail';

// Shared CI runners can take several seconds to mount a portal dialog.
configure({ asyncUtilTimeout: 10_000 });

const me = { id: 'me', name: 'Luna', username: 'luna', image: null };
const friend = { id: 'friend', name: 'Sage Willow', username: 'sage', image: '/uploads/profile.png' };
const onMessage = vi.fn();
const api = vi.fn<typeof fetch>();

function notes(lifetime = 300_000) {
  const now = Date.now();
  return Response.json({
    viewer: me.id, now, members: [
      { ...me, online: false, note: null },
      { ...friend, online: true, note: { text: 'Pulled the Moon', expiresAt: now + lifetime } },
    ],
  });
}

beforeEach(() => {
  api.mockImplementation(async (_, options) => {
    if (options?.method !== 'PUT') return notes();
    const { text, userId } = JSON.parse(String(options.body));
    expect(userId).toBe(me.id);
    return Response.json({ note: text && { text, expiresAt: Date.now() + 86_400_000 } });
  });
  vi.stubGlobal('fetch', api);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); vi.useRealTimers(); });

it('shows a skeleton then opens a conversation from an avatar or a full note', { timeout: 20_000 }, async () => {
  render(<NotesRail user={me} onMessage={onMessage} />);
  expect(screen.getByRole('status', { name: 'Loading notes' })).toBeInTheDocument();
  expect(await screen.findByText('Sage')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Message Sage Willow, online now' }));
  expect(onMessage).toHaveBeenCalledWith(expect.objectContaining(friend));
  fireEvent.click(screen.getByText('Pulled the Moon'));
  fireEvent.click(screen.getByRole('button', { name: 'Reply in Messages' }));
  expect(onMessage).toHaveBeenCalledTimes(2);
  expect(api).toHaveBeenCalledTimes(1);
});

it('keeps failed drafts, replaces and removes a note without sending a DM', { timeout: 20_000 }, async () => {
  render(<NotesRail user={me} onMessage={onMessage} />);
  fireEvent.click(await screen.findByText('Your note'));
  const input = screen.getByLabelText('Note text');
  fireEvent.change(input, { target: { value: '🌙'.repeat(61) } });
  const submit = screen.getByRole('button', { name: 'Share note' });
  expect(submit).toBeDisabled();
  fireEvent.change(input, { target: { value: 'Moon check-in' } });
  api.mockResolvedValueOnce(Response.json({ error: 'Try again' }, { status: 503 }));
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
  expect(input).toHaveValue('Moon check-in');
  fireEvent.click(submit);
  fireEvent.click(await screen.findByText('Moon check-in'));
  fireEvent.change(screen.getByLabelText('Note text'), { target: { value: 'Dusk' } });
  fireEvent.click(screen.getByRole('button', { name: 'Update note' }));
  fireEvent.click(await screen.findByText('Dusk'));
  fireEvent.click(screen.getByRole('button', { name: 'Remove note' }));
  await waitFor(() => expect(screen.queryByText('Dusk')).not.toBeInTheDocument());
  expect(screen.getByText('Your note')).toBeInTheDocument();
  expect(onMessage).not.toHaveBeenCalled();
});

it('expires a note and its open preview without requiring another request', { timeout: 20_000 }, async () => {
  vi.useFakeTimers();
  api.mockImplementationOnce(async () => notes(1000));
  await act(async () => { render(<NotesRail user={me} onMessage={onMessage} />); });
  fireEvent.click(screen.getByText('Pulled the Moon'));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.queryByText('Pulled the Moon')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByText('Sage')).toBeInTheDocument();
  expect(api).toHaveBeenCalledTimes(1);
});

it('drops visible notes immediately on a block and refuses a stale account response', { timeout: 20_000 }, async () => {
  const view = render(<NotesRail user={me} onMessage={onMessage} />);
  await screen.findByText('Sage');
  api.mockImplementationOnce(() => new Promise<Response>(() => {}));
  act(() => { window.dispatchEvent(new Event('spellful:peer-safety')); });
  expect(screen.queryByText('Sage')).not.toBeInTheDocument();
  view.rerender(<NotesRail user={{ id: 'other' }} onMessage={onMessage} />);
  expect(await screen.findByText('Retry notes')).toBeInTheDocument();
  expect(screen.queryByText('Sage')).not.toBeInTheDocument();
});
