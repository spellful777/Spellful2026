import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: { user: { id: 'member', name: 'Luna' } }, isPending: false }),
}));
vi.mock('./CommentGifPicker', () => ({
  CommentGifPicker: ({ onPick }: { onPick: (url: string) => void }) => <button type="button"
    onClick={() => onPick('https://media.giphy.com/media/moon/giphy.gif')}>Select moon GIF</button>,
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

function mount(sparkAuthor: string | undefined = '@seven', gifsEnabled = true, permalink = false) {
  const createReply = vi.fn(async (_request: RequestInit) => Response.json({ id: 8 }));
  const onSubmitted = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, request?: RequestInit) => {
    const url = new URL(String(input), window.location.href).pathname;
    if (url === '/api/community/posts/7/replies' && request?.method === 'POST') return createReply(request);
    if (url === '/api/account/privacy-settings') return Response.json({ settings: { commentGifsEnabled: gifsEnabled } });
    if (url === '/api/community/spark-media/config') return Response.json({ enabled: true, photos: 4, photoBytes: 10485760, videoBytes: 52428800, videoSeconds: 30 });
    throw new Error('Unexpected reply request: ' + url);
  }));
  render(<MemoryRouter><ReplyComposer permalink={permalink} postId={7} replyTo={null} sparkAuthor={sparkAuthor}
    fieldRef={createRef<HTMLTextAreaElement>()} onClear={vi.fn()} onSubmitted={onSubmitted}
    isLocked={false} canFollowUp={false} /></MemoryRouter>);
  return { createReply, onSubmitted };
}

it('selects a GIF without sending, preserves the existing message, and sends the edited message with the GIF', async () => {
  const { createReply, onSubmitted } = mount();
  const field = screen.getByRole('textbox', { name: 'Write a reply' });
  fireEvent.change(field, { target: { value: 'Before choosing.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Choose a GIF' }));
  fireEvent.click(screen.getByRole('button', { name: 'Select moon GIF' }));
  expect(createReply).not.toHaveBeenCalled();
  expect(field).toHaveValue('Before choosing.');
  expect(field).toHaveFocus();
  expect(field).not.toHaveAttribute('readonly');
  fireEvent.change(field, { target: { value: 'My GIF reply.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(8, undefined));
  expect(JSON.parse(createReply.mock.calls[0][0].body as string)).toMatchObject({ body: 'My GIF reply.', gifUrl: 'https://media.giphy.com/media/moon/giphy.gif', mediaIds: [] });
});

it('retains a GIF and message when reopening a reply and only removes the GIF on request', async () => {
  mount();
  fireEvent.change(screen.getByRole('textbox', { name: 'Write a reply' }), { target: { value: 'Keep this reply.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Choose a GIF' }));
  fireEvent.click(screen.getByRole('button', { name: 'Select moon GIF' }));
  expect(JSON.parse(sessionStorage.getItem(draftKey)!)).toMatchObject({ body: 'Keep this reply.', gifUrl: 'https://media.giphy.com/media/moon/giphy.gif' });
  cleanup();
  mount();
  expect(screen.getByRole('textbox', { name: 'Write a reply' })).toHaveValue('Keep this reply.');
  fireEvent.click(screen.getByRole('button', { name: 'Remove GIF' }));
  expect(screen.getByRole('textbox', { name: 'Write a reply' })).toHaveValue('Keep this reply.');
  expect(screen.queryByRole('img', { name: 'Member-selected animated GIF' })).not.toBeInTheDocument();
});

it.each(['photo', 'video'])('restores an attached %s, keeps the message editable and submits both together', async kind => {
  sessionStorage.setItem(draftKey, JSON.stringify({ body: 'Saved message.', photos: [{ id: mediaId, kind, name: 'moon.' + (kind === 'video' ? 'mp4' : 'png') }] }));
  const { createReply } = mount();
  const field = screen.getByRole('textbox', { name: 'Write a reply' });
  expect(field).toHaveValue('Saved message.');
  expect(screen.getByRole('button', { name: 'Choose a GIF' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Video' })).toBeInTheDocument();
  fireEvent.change(field, { target: { value: 'Message with my ' + kind + '.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  await waitFor(() => expect(createReply).toHaveBeenCalledOnce());
  expect(JSON.parse(createReply.mock.calls[0][0].body as string)).toMatchObject({ body: 'Message with my ' + kind + '.', mediaIds: [mediaId] });
});

it('shows the GIF option for forum replies and respects a disabled member preference', async () => {
  mount('');
  expect(screen.getByRole('button', { name: 'Choose a GIF' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Choose a GIF' }));
  fireEvent.click(screen.getByRole('button', { name: 'Select moon GIF' }));
  expect(screen.getByRole('textbox', { name: 'Write a reply' })).not.toHaveAttribute('readonly');
  cleanup();
  sessionStorage.clear();
  mount('@seven', false);
  await act(async () => {});
  expect(screen.queryByRole('button', { name: 'Choose a GIF' })).not.toBeInTheDocument();
});

it.each(['@seven', ''])('expands the inline permalink field and sends replies for an author of %s', async sparkAuthor => {
  const { createReply, onSubmitted } = mount(sparkAuthor, true, true);
  const field = screen.getByPlaceholderText('Post your reply...');
  expect(field).toHaveAttribute('rows', '1');
  expect(screen.getByRole('button', { name: 'Reply' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Choose a GIF' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reply options' }));
  expect(screen.getByRole('button', { name: 'Choose a GIF' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Photos' })).toBeVisible();
  Object.defineProperty(field, 'scrollHeight', { configurable: true, value: 88 });
  const body = 'Two lines\nunder the moon.';
  fireEvent.change(field, { target: { value: body } });
  expect(field.style.height).toBe('88px');
  fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
  await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(8, undefined));
  expect(JSON.parse(String(createReply.mock.calls[0][0].body))).toMatchObject({ body, parentId: null });
});
