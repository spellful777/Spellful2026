import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: { user: { id: 'member', name: 'Luna' } }, isPending: false }),
}));

import { ReplyComposer } from './CommunityReplyComposer';

const draftKey = 'reply-draft:member:7:root';
const mediaId = '3df5bbf7-17eb-4a89-947a-04a8cdbd9413';
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.stubGlobal('CSS', { supports: () => false });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mount(sparkAuthor: string | undefined = '@seven') {
  const createReply = vi.fn(async (_request: RequestInit) => Response.json({ id: 8 }));
  const onSubmitted = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, request?: RequestInit) => {
    const url = new URL(String(input), window.location.href).pathname;
    if (url === '/api/community/posts/7/replies' && request?.method === 'POST') return createReply(request);
    if (url === '/api/community/spark-media/config') return Response.json({ enabled: true, photos: 4, photoBytes: 10485760, videoBytes: 52428800, videoSeconds: 30 });
    throw new Error('Unexpected reply request: ' + url);
  }));
  render(<MemoryRouter><ReplyComposer postId={7} replyTo={null} sparkAuthor={sparkAuthor}
    fieldRef={createRef<HTMLTextAreaElement>()} onClear={vi.fn()} onSubmitted={onSubmitted}
    isLocked={false} canFollowUp={false} /></MemoryRouter>);
  return { createReply, onSubmitted };
}

it.each(['@seven', ''])('restores only the caption of an old reply draft in %s', async author => {
  sessionStorage.setItem(draftKey, JSON.stringify({ body: 'Keep my reply.', gifUrl: 'https://example.test/moon.gif' }));
  const { createReply } = mount(author);
  expect(screen.getByRole('textbox', { name: 'Write a reply' })).toHaveValue('Keep my reply.');
  expect(screen.queryByRole('button', { name: /GIF/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: author ? 'Send reply' : 'Post Reply' }));
  await waitFor(() => expect(createReply).toHaveBeenCalledOnce());
  const payload = JSON.parse(createReply.mock.calls[0][0].body as string);
  expect(payload.body).toBe('Keep my reply.');
  expect(payload).not.toHaveProperty('gifUrl');
});

it.each(['photo', 'video'])('restores an attached %s, keeps the message editable and submits both together', async kind => {
  sessionStorage.setItem(draftKey, JSON.stringify({ body: 'Saved message.', photos: [{ id: mediaId, kind, name: 'moon.' + (kind === 'video' ? 'mp4' : 'png') }] }));
  const { createReply } = mount();
  const field = screen.getByRole('textbox', { name: 'Write a reply' });
  expect(field).toHaveValue('Saved message.');
  expect(screen.queryByRole('button', { name: /GIF/i })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Video' })).toBeInTheDocument();
  fireEvent.change(field, { target: { value: 'Message with my ' + kind + '.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  await waitFor(() => expect(createReply).toHaveBeenCalledOnce());
  expect(JSON.parse(createReply.mock.calls[0][0].body as string)).toMatchObject({ body: 'Message with my ' + kind + '.', mediaIds: [mediaId] });
});
