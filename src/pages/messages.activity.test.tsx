import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import MessagesPage from './messages';

vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: { user: { id: 'recipient' } }, isPending: false }) }));
vi.mock('@dr.pogodin/react-helmet', () => ({ Helmet: () => null }));
vi.mock('@/hooks/useMessengerSSE', () => ({ useMessengerSSE: () => {} }));
const readiness = vi.hoisted(() => ({ wait: undefined as Promise<{ publicKeyJwk: object }> | undefined }));
vi.mock('@/lib/dm-crypto', () => ({ ensureMessagingKeys: async () => readiness.wait ?? ({ publicKeyJwk: {} }), encryptMessage: vi.fn(), decryptMessage: async () => 'Decrypted fixture' }));
vi.mock('@/components/OnlineDot', () => ({ OnlineDot: () => null }));
vi.mock('@/components/NotesRail', () => ({ default: () => null }));
vi.mock('@/components/InstallSpellful', () => ({ InstallBanner: () => null }));
vi.mock('@/components/MessagingPrivacyModal', () => ({ default: () => null }));
vi.mock('@/components/BlockedMembersModal', () => ({ default: () => null }));
vi.mock("@/components/KeyRecovery", () => ({ default: () => null }));

const conversation = {
  id: 12, updatedAt: '2026-11-30T10:00:00Z', unreadCount: 1, lastMessage: null,
  otherUser: { id: 'hexley', username: 'hexley', name: 'Hexley', image: null },
};
const message = {
  id: 70, conversationId: 12, senderId: 'hexley', ciphertext: '', iv: '', status: 'sent',
  createdAt: '2026-11-30T09:00:00Z', readAt: null, systemMessage: 'The exact message from Activity.',
};
let targetStatus: number;
let pending: boolean;
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

// A jsdom render with the full inbox and portal dialogs can exceed one
// second on a shared CI runner.
configure({ asyncUtilTimeout: 10000 });
beforeEach(() => {
  targetStatus = 200;
  pending = false;
  readiness.wait = undefined;
  HTMLElement.prototype.scrollIntoView = vi.fn();
  fetchMock = vi.fn<typeof fetch>(async (input: RequestInfo | URL) => {
    const url = String(input);
    let value: unknown = {};
    let status = 200;
    if (url.startsWith('/api/conversations?')) value = { conversations: pending ? [] : [conversation], hasMore: false };
    else if (url === '/api/message-requests') value = { requests: pending ? [{ id: 7, conversationId: 12, requesterId: 'hexley', requesterName: 'Hexley', requesterUsername: 'hexley', requesterImage: null, latest: null }] : [] };
    else if (url === '/api/groups') value = { groups: [] };
    else if (url === '/api/coven') value = { connections: [] };
    else if (url.startsWith('/api/keys?')) value = { publicKey: null };
    else if (url.includes('/wallpaper')) value = { themeId: 'default', customImageUrl: null, dimAmount: 40, blurAmount: 0 };
    else if (url.includes('/coven/status')) value = { status: null, connectionId: null };
    else if (url.includes('/messages?target=')) { status = targetStatus; value = status === 200 ? { messages: [message], hasMore: true, oldestId: 70 } : { error: 'Message unavailable' }; }
    else if (url.endsWith('/messages')) value = { messages: [{ ...message, id: 300, systemMessage: 'Newest message' }], hasMore: true, oldestId: 300 };
    else if (url === '/api/presence/batch') value = { presence: {} };
    return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function show(search = '?conversation=12&message=70') {
  return render(<MemoryRouter initialEntries={['/community/notifications', { pathname: '/messages', search, state: { fromActivity: true } }]} initialIndex={1}>
    <Routes>
      <Route path="/messages" element={<><Link to="/messages?conversation=12&message=71">Open another notification</Link><MessagesPage /></>} />
      <Route path="/community/notifications" element={<h1>Activity fixture</h1>} />
    </Routes>
  </MemoryRouter>);
}

describe('Browser notification opt-in', () => {
  it('prepares silently, asks on click and lets a member retry a failed registration', async () => {
    const requestPermission = vi.fn(async () => {
      vi.stubGlobal('Notification', { permission: 'granted', requestPermission });
      return 'granted';
    });
    const reg = { pushManager: { getSubscription: async () => ({ toJSON: () => ({ endpoint: 'https://example.invalid/push' }) }) } };
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    vi.stubGlobal('PushManager', function PushManager() {});
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { register: async () => reg } });
    const normalFetch = fetchMock.getMockImplementation()!;
    let subscriptions = 0;
    fetchMock.mockImplementation(async (input, options) => {
      if (input === '/api/push/vapid-key') return new Response(JSON.stringify({ publicKey: 'test' }));
      if (input === '/api/push/subscribe') return new Response('{}', { status: ++subscriptions === 1 ? 503 : 200 });
      if (input === '/api/push/test') return new Response('{}', { status: 409 });
      return normalFetch(input, options);
    });
    show('');
    fireEvent.click(await screen.findByRole('button', { name: 'Message settings' }));
    const button = await screen.findByRole('button', { name: 'Enable push notifications' });
    expect(requestPermission).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(requestPermission).toHaveBeenCalledOnce();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry push registration' }));
    fireEvent.click(await screen.findByRole('button', { name: /Test push notification/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry push registration' }));
    await screen.findByRole('button', { name: /Test push notification/ });
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(subscriptions).toBe(3);
  });
});

describe('Activity message links', () => {
  it('ignores a delayed response for an older target in the same conversation', async () => {
    let finishOriginal!: (response: Response) => void;
    const delayed = new Promise<Response>(resolve => { finishOriginal = resolve; });
    const normalFetch = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, options) => {
      const url = String(input);
      if (url.includes('/messages?target=70')) return delayed;
      if (url.includes('/messages?target=71')) return new Response(JSON.stringify({ messages: [{ ...message, id: 71, systemMessage: 'Second notified message' }], hasMore: false }));
      return normalFetch(input, options);
    });
    show();
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/messages?target=70'))).toBe(true));
    fireEvent.click(screen.getByRole('link', { name: 'Open another notification' }));
    await screen.findAllByText('Second notified message');
    await act(async () => { finishOriginal(new Response(JSON.stringify({ messages: [message], hasMore: false }))); await delayed; });
    expect(screen.queryByText('The exact message from Activity.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Second notified message').length).toBeGreaterThan(0);
  });

  it('opens an Activity target even while messaging key setup is pending', async () => {
    let ready!: (value: { publicKeyJwk: object }) => void;
    readiness.wait = new Promise(resolve => { ready = resolve; });
    show();
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/conversations?'))).toBe(true));
    await screen.findByText('The exact message from Activity.');
    await act(async () => ready({ publicKeyJwk: {} }));
    await screen.findAllByText('The exact message from Activity.');
  });

  it('reports a malformed message link instead of loading unrelated messages', async () => {
    show('?conversation=12&message=bad');
    await screen.findByText('This message link is invalid.');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/12/messages'))).toBe(false);
  });

  it('clears a previous unavailable notice when retry successfully loads the exact target', async () => {
    targetStatus = 404;
    show();
    await screen.findAllByText('This message is no longer available.');
    targetStatus = 200;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findAllByText('The exact message from Activity.');
    expect(screen.queryByText('This message is no longer available.')).not.toBeInTheDocument();
    expect(screen.queryByText('Newest message')).not.toBeInTheDocument();
  });

  it('opens the exact existing conversation and focuses the notified message', async () => {
    show();
    await screen.findAllByText('The exact message from Activity.');
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-message-id', '70'));
    expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/conversations/12/messages?target=70')).toBe(true);
    expect(fetchMock.mock.calls.some(([url, options]) => String(url) === '/api/conversations' && options?.method === 'POST')).toBe(false);
    expect(screen.queryByText('Newest message')).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Back to Activity' })[0]);
    await screen.findByRole('heading', { name: 'Activity fixture' });
  });

  it.each([403, 404])('shows unavailable for rejected target (%i), never falls back to another message', async status => {
    targetStatus = status;
    show();
    await screen.findAllByText('This message is no longer available.');
    expect(screen.queryByText('The exact message from Activity.')).not.toBeInTheDocument();
    expect(screen.queryByText('Newest message')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/conversations/12/messages')).toBe(false);
  });

  it('opens a pending message request for review without accepting it', async () => {
    pending = true;
    show();
    await screen.findAllByText('The exact message from Activity.');
    expect(screen.getAllByRole('button', { name: 'Accept' }).length).toBeGreaterThan(0);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/accept'))).toBe(false);
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-message-id', '70'));
  });
});

describe('Member inbox controls', () => {
  function ordinaryThread() {
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, options) => {
      const url = String(input);
      if (url === '/api/conversations/12/messages') return Response.json({ messages: [
        { ...message, systemMessage: null, ciphertext: 'example', iv: 'example' },
      ] });
      if (url === '/api/keys?userId=hexley') return Response.json({ publicKey: 'test' });
      if (url === '/api/community/blocks' || url === '/api/messages/70/report') return Response.json({ error: 'Unavailable' }, { status: 503 });
      return base(input, options);
    });
  }

  it('offers report on an incoming message and retains notes after an unsuccessful submission', async () => {
    ordinaryThread();
    show('?conversation=12');
    fireEvent.click(await screen.findByRole('button', { name: 'Message options' }));
    fireEvent.click(await screen.findByRole('button', { name: /Report message/ }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Reason' }), { target: { value: 'spam' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Additional details/ }), { target: { value: 'Example note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not submit');
    expect(screen.getByDisplayValue('Example note')).toBeInTheDocument();
    expect(screen.queryByText('Report submitted')).not.toBeInTheDocument();
  });

  it('sends the member identifier and keeps the conversation when a block fails', async () => {
    ordinaryThread();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      show('?conversation=12');
      fireEvent.click(await screen.findByRole('button', { name: 'Message options' }));
      fireEvent.click(await screen.findByRole('button', { name: /Block member/ }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Block could not be confirmed');
      const request = fetchMock.mock.calls.find(([url]) => url === '/api/community/blocks');
      expect(JSON.parse(String(request?.[1]?.body))).toEqual({ userId: 'hexley' });
      expect(screen.getByText('Decrypted fixture')).toBeInTheDocument();
    } finally { confirm.mockRestore(); }
  });

  it('holds composition until a recipient key is available and supports retry', async () => {
    show('?conversation=12');
    await screen.findByText('Newest message');
    const field = screen.getByRole('textbox', { name: 'Write a message' });
    expect(field).toBeDisabled();
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, options) => String(input).startsWith('/api/keys?')
      ? Response.json({ publicKey: 'fixture' }) : base(input, options));
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(field).toBeEnabled());
  });

  it('restores trash to private drafts without a send status', async () => {
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, options) => {
      if (input === '/api/conversations/12/messages?status=trashed') return Response.json({ messages: [
        { ...message, senderId: 'recipient', status: 'trashed', systemMessage: null, ciphertext: 'example', iv: 'example' },
      ] });
      if (input === '/api/messages/70') return Response.json({ ok: true });
      return base(input, options);
    });
    show('?conversation=12');
    await screen.findByText('Newest message');
    fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Message options' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore to drafts' }));
    const request = fetchMock.mock.calls.find(([url]) => url === '/api/messages/70');
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({ restore: true });
    await screen.findByText('Trash is empty.');
  });

  it('reconciles removals after a connection outage instead of only appending newer messages', async () => {
    show('?conversation=12');
    await screen.findByText('Newest message');
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, options) => {
      if (input === '/api/conversations/12/messages') return Response.json({ messages: [] });
      return base(input, options);
    });
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/conversations/12/messages').length).toBeGreaterThan(1);
    await waitFor(() => expect(screen.queryByText('Newest message')).not.toBeInTheDocument());
  });

  it('opens an encoded member profile link with the nested profile response', async () => {
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, options) => {
      if (input === '/api/profile/~hexley') return Response.json({ profile: conversation.otherUser });
      if (input === '/api/conversations' && options?.method === 'POST') return Response.json({ id: 12 });
      return base(input, options);
    });
    show('?with=~hexley');
    await screen.findByText('Newest message');
    const request = fetchMock.mock.calls.find(([url]) => url === '/api/conversations');
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({ recipientId: 'hexley' });
  });
});

it('offers safety on a received group message and removes a hidden peer without dropping a draft', async () => {
  const normal = fetchMock.getMockImplementation()!;
  let hidden = false;
  fetchMock.mockImplementation(async (input, options) => {
    const url = String(input);
    if (url === '/api/groups') return Response.json({ groups:[{ id:3, name:'Test circle', memberCount:2 }] });
    if (url === '/api/groups/3/messages') return Response.json({ messages:hidden ? [] : [
      { ...message, groupId:3, systemMessage:null, content:'Received in a group' },
    ] });
    if (url === '/api/groups/3/members') return Response.json({ members:[] });
    if (url === '/api/community/hides') { hidden = true; return Response.json({ hidden:true }); }
    return normal(input, options);
  });
  show('?group=3');
  const field = await screen.findByRole('textbox', {name:'Message the group'});
  fireEvent.change(field,{target:{value:'Unsent group draft'}});
  fireEvent.click(await screen.findByRole('button',{name:'Safety options for this message'}));
  expect(await screen.findByRole('button',{name:'Report message'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Hide member'}));
  fireEvent.click(await screen.findByRole('button',{name:/confirm hide|hide member/i}));
  await waitFor(()=>expect(screen.queryByText('Received in a group')).not.toBeInTheDocument());
  expect(hidden).toBe(true);
  expect(screen.getByRole('textbox',{name:'Message the group'})).toHaveValue('Unsent group draft');
});
