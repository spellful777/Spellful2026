import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installPeerResponses } from '@/lib/peer-activity';
import { PeerAgreement } from './PeerAgreement';

const url = '/api/community/posts/7/replies';
const init = { method: 'POST', body: '{"body":"Merry meet","draftToken":"one"}' };
let accepted: boolean;
let network: ReturnType<typeof vi.fn>;
let restore: () => void;
const attempts = () => network.mock.calls.filter(([path]) => path === url);

beforeEach(() => {
  accepted = false;
  network = vi.fn(async (path: string) => {
    if (path === '/api/community/acceptance') { accepted = true; return Response.json({ accepted: true }); }
    return accepted ? Response.json({ id: 9 }, { status: 201 }) : Response.json({ error: 'Review the rules' }, { status: 428 });
  });
  vi.stubGlobal('fetch', network);
  restore = installPeerResponses();
});
afterEach(() => { cleanup(); restore(); vi.unstubAllGlobals(); });

it('publishes the same reply once after the member accepts', async () => {
  render(<PeerAgreement />);
  const reply = fetch(url, init);
  fireEvent.click(await screen.findByRole('button', { name: 'Accept Terms and Community Rules' }));
  expect((await reply).status).toBe(201);
  expect(attempts()).toEqual([[url, init], [url, init]]);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('publishes nothing when the member keeps browsing, and asks again next time', async () => {
  render(<PeerAgreement />);
  for (const expected of [1, 2]) {
    const reply = fetch(url, init);
    fireEvent.click(await screen.findByRole('button', { name: 'Keep browsing' }));
    expect((await reply).status).toBe(428);
    expect(attempts()).toHaveLength(expected);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }
  expect(accepted).toBe(false);
});

it('returns the refusal when the dialog is missing or goes away', async () => {
  expect((await fetch(url, init)).status).toBe(428);
  const { unmount } = render(<PeerAgreement />);
  const reply = fetch(url, init);
  await screen.findByRole('dialog');
  unmount();
  expect((await reply).status).toBe(428);
  expect(attempts()).toHaveLength(2);
});
