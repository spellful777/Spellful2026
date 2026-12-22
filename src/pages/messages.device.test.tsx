import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import MessagesPage from './messages';
import { earlierUnavailable } from '@/lib/dm-history';

const device = vi.hoisted(() => ({
  linked: false, blocked: false, check: vi.fn(), refetch: vi.fn(), reset: vi.fn(), link: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: { user: { id: 'me' } }, isPending: false, refetch: device.refetch }),
}));
vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: () => null }));
vi.mock('@/hooks/useMessengerSSE', () => ({ useMessengerSSE: () => {} }));
vi.mock('@/components/NotesRail', () => ({ default: () => null }));
vi.mock('@/components/OnlineDot', () => ({ OnlineDot: () => null }));
vi.mock('@/lib/dm-crypto', () => ({
  ensureMessagingKeys: device.check,
  resetMessagingKey: device.reset,
  linkMessagingDevice: device.link,
  needsDeviceLink: (error: Error) => error.message === 'link',
  decryptMessage: async (text: string) => device.linked && text === 'new' ? 'Readable text' : null,
}));

configure({ asyncUtilTimeout: 10000 });
beforeEach(() => {
  device.linked = false;
  device.blocked = false;
  device.check.mockImplementation(async () => {
    if (device.blocked) throw new Error('offline');
    if (!device.linked) throw new Error('link');
  });
  device.link.mockImplementation(async () => { device.linked = true; });
  device.reset.mockImplementation(async () => { device.linked = true; });
  HTMLElement.prototype.scrollIntoView = vi.fn();
  const otherUser = { id: 'peer', username: 'sage', name: 'Sage', image: null, publicKey: 'peer-key' };
  const row = { id: 12, updatedAt: new Date().toISOString(), unreadCount: 0, lastMessage: null, otherUser };
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('/api/conversations?')) return Response.json({ conversations: [row] });
    if (url.startsWith('/api/keys?')) return Response.json({ publicKey: 'peer-key' });
    if (url === '/api/conversations/12/messages') {
      return Response.json({ messages: ['old', 'new'].map((ciphertext, index) => ({
        id: 40 + index, conversationId: 12, senderId: 'peer', ciphertext, iv: 'iv',
        createdAt: row.updatedAt, readAt: null, status: 'sent',
      })) });
    }
    return Response.json({ ok: true, presence: {}, groups: [], requests: [], invitations: [] });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

function show(path: string) {
  render(<MemoryRouter initialEntries={[path]}><MessagesPage /></MemoryRouter>);
}

it('keeps the inbox and thread open while linking and recovers only readable messages', async () => {
  show('/messages');
  fireEvent.click(await screen.findByText('Retry'));
  await screen.findByText(/This device still needs a messaging key/);
  expect(device.refetch).toHaveBeenCalledOnce();
  expect(device.check).toHaveBeenCalledTimes(2);
  fireEvent.click(await screen.findByText('Sage'));
  expect(await screen.findAllByText(earlierUnavailable)).toHaveLength(2);
  const input = screen.getByLabelText('Write a message');
  fireEvent.change(input, { target: { value: 'Unsent words' } });
  expect(screen.getByLabelText('Send message')).toBeDisabled();
  fireEvent.click(screen.getByText('Link this device'));
  fireEvent.change(await screen.findByLabelText('Encrypted backup'), { target: { value: 'backup' } });
  fireEvent.change(screen.getByLabelText('Recovery code'), { target: { value: 'code' } });
  fireEvent.click(screen.getByText('Link device'));
  await screen.findByText('Readable text');
  expect(screen.getAllByText(earlierUnavailable)).toHaveLength(1);
  expect(device.link).toHaveBeenCalledWith('me', 'backup', 'code');
  expect(device.reset).not.toHaveBeenCalled();
  expect(input).toHaveValue('Unsent words');
  expect(screen.getByLabelText('Send message')).toBeEnabled();
}, 30000);

it('offers reset on a deep-linked thread only after a verified mismatch and explicit confirmation', async () => {
  device.blocked = true;
  show('/messages?conversation=12');
  await screen.findAllByText(earlierUnavailable);
  expect(screen.queryByText('Reset / generate new key')).not.toBeInTheDocument();
  device.blocked = false;
  fireEvent.click(await screen.findByText('Retry'));
  fireEvent.click(await screen.findByText('Reset / generate new key'));
  await screen.findByText(/Earlier messages may become unreadable/);
  fireEvent.click(screen.getByText('Cancel'));
  expect(device.reset).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Reset / generate new key'));
  fireEvent.click(await screen.findByText('Generate new key for this device'));
  await waitFor(() => expect(device.reset).toHaveBeenCalledOnce());
  await screen.findByText('Private messaging is ready on this device.');
  expect(screen.getByLabelText('Write a message')).toBeEnabled();
}, 30000);
