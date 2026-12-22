import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import MessagesPage from './messages';

vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: { user: { id: 'me' } }, isPending: false }),
}));
vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: () => null }));
vi.mock('@/hooks/useMessengerSSE', () => ({ useMessengerSSE: () => {} }));
vi.mock('@/components/NotesRail', () => ({ default: () => null }));
vi.mock('@/components/OnlineDot', () => ({ OnlineDot: () => null }));
vi.mock('@/components/KeyRecovery', () => ({ default: () => null }));
vi.mock('@/lib/dm-crypto', () => ({
  ensureMessagingKeys: async () => {},
  needsDeviceLink: () => false,
  messagingPublicKey: async () => 'mine',
  encryptMessage: async () => ({ ciphertext: 'sealed', iv: 'iv', senderPublicKey: 'mine', recipientPublicKey: 'theirs' }),
  decryptMessage: async () => 'From a peer',
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function open(group = false) {
  const conversation = {
    id: 1, updatedAt: '2026-01-05T00:00:00Z', unreadCount: 0, lastMessage: null,
    otherUser: { id: 'peer', username: 'peer', name: 'Mira', image: null, publicKey: 'theirs' },
  };
  const sends: { body: Record<string, unknown>; finish: (response: Response) => void }[] = [];
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, options?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('/api/conversations?')) return Response.json({ conversations: [conversation] });
    if (url.startsWith('/api/keys?')) return Response.json({ publicKey: 'theirs' });
    if (url === '/api/groups') return Response.json({ groups: [{ id: 2, name: 'Circle' }] });
    if (url === '/api/coven') return Response.json({ connections: [] });
    if (url.endsWith('/messages')) {
      const body = JSON.parse(String(options?.body ?? '{}'));
      if (options?.method === 'POST' && body.status !== 'draft') {
        return new Promise<Response>(finish => sends.push({ body, finish }));
      }
      return Response.json({ messages: [] });
    }
    return Response.json({ ok: true, invitations: [], members: [], requests: [], presence: {} });
  });
  render(<MemoryRouter initialEntries={['/messages?' + (group ? 'group=2' : 'conversation=1')]}><MessagesPage /></MemoryRouter>);
  const input = await screen.findByLabelText(group ? 'Message the group' : 'Write a message', {}, { timeout: 10000 });
  await waitFor(() => expect(input).toBeEnabled(), { timeout: 10000 });
  const submit = async (value: string) => {
    const index = sends.length;
    fireEvent.change(input, { target: { value } });
    const button = screen.getByLabelText(group ? 'Send' : 'Send message');
    await waitFor(() => expect(button).toBeEnabled(), { timeout: 10000 });
    fireEvent.click(button);
    await waitFor(() => expect(sends).toHaveLength(index + 1), { timeout: 10000 });
    return sends[index];
  };
  return { input, submit };
}

it.each([false, true])('shows pending, rolls back, then confirms one copy with the same retry key (group = %s)', async group => {
  const { input, submit } = await open(group);
  const text = 'Look at the moon';
  const first = await submit(text);
  expect(input).toHaveValue('');
  expect(screen.getByText('Sending…')).toBeVisible();
  expect(screen.getByText(text)).toBeVisible();
  if (!group) {
    expect(JSON.stringify(first.body)).not.toContain(text);
    expect(first.body).toMatchObject({ ciphertext: 'sealed', iv: 'iv', senderPublicKey: 'mine', recipientPublicKey: 'theirs' });
  }
  await act(async () => first.finish(Response.json({ error: 'Offline' }, { status: 503 })));
  expect(input).toHaveValue(text);
  expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
  expect(screen.queryByText(text)).not.toBeInTheDocument();
  const retry = await submit(text);
  expect(retry.body.idempotencyKey).toBeTruthy();
  expect(retry.body.idempotencyKey).toBe(first.body.idempotencyKey);
  await act(async () => retry.finish(Response.json(group ? { messageId: 4 } : { id: 4 })));
  expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
  expect(screen.getAllByText(text)).toHaveLength(1);
  expect(input).toHaveValue('');
}, 30000);

it('never replaces a newer draft with the text of a failed send', async () => {
  const { input, submit } = await open();
  const first = await submit('Earlier message');
  fireEvent.change(input, { target: { value: 'New draft' } });
  await act(async () => first.finish(Response.json({ error: 'Offline' }, { status: 503 })));
  expect(input).toHaveValue('New draft');
  expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
}, 30000);
