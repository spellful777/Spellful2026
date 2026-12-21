import { startSparkReadingDraft, loadSparkReadingDraft, clearSparkReadingDraft } from '@/lib/spark-reading-draft';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({
    session: { user: { id: 'member', name: 'Luna', username: 'luna' } },
    isPending: false,
  }),
}));
vi.mock('@dr.pogodin/react-helmet', () => ({
  Helmet: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./CommentGifPicker', () => ({
  CommentGifPicker: ({ onPick }: { onPick: (url: string) => void }) => <button type="button"
    onClick={() => onPick('https://media.giphy.com/media/moon/giphy.gif')}>Select moon GIF</button>,
}));

import SparkComposer from './SparkComposer';

const draftKey = 'community:draft:member:post';

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.stubGlobal('CSS', { supports: () => false });
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function PostDestination() {
  const location = useLocation();
  return <h1>Published {location.state?.publishedPost} to {location.pathname + location.search}</h1>;
}

function mount(
  createPost = vi.fn(async (_request: RequestInit) => Response.json({ id: 42 })),
  props: ComponentProps<typeof SparkComposer> = {},
  uploadsEnabled = false,
  path = '/community/new?kind=spark',
) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, request?: RequestInit) => {
    const url = new URL(String(input), window.location.href).pathname;
    if (url === '/api/community/posts' && request?.method === 'POST') return createPost(request);
    if (url === '/api/community/categories') return Response.json([{ id: 9, slug: 'moon', name: 'Moon', membersOnly: true }]);
    if (url === '/api/account/privacy-settings') return Response.json({ settings: { commentGifsEnabled: true } });
    if (url === '/api/community/spark-media/config') {
      return Response.json({ enabled: uploadsEnabled, photos: 4, photoBytes: 10485760, videoBytes: 52428800, videoSeconds: 30 });
    }
    if (url.includes('/api/community/spark-media/') && request?.method === 'DELETE') return Response.json({});
    throw new Error('Unexpected composer request: ' + url);
  }));
  render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<PostDestination />} />
      <Route path="/community" element={<PostDestination />} />
      <Route path="/community/moon" element={<PostDestination />} />
      <Route path="*" element={<SparkComposer inline {...props} />} />
    </Routes>
  </MemoryRouter>);
  return createPost;
}

it('keeps an empty or whitespace-only post disabled and rejects direct form submission', async () => {
  const onPublished = vi.fn();
  const createPost = mount(undefined, { onPublished });
  const field = screen.getByRole('textbox', { name: 'Your Post' });
  expect(screen.getByRole('button', { name: 'Post' })).toBeDisabled();
  fireEvent.submit(field.closest('form')!);
  fireEvent.change(field, { target: { value: '   ' } });
  expect(screen.getByRole('button', { name: 'Post' })).toBeDisabled();
  fireEvent.submit(field.closest('form')!);
  await act(async () => {});
  expect(createPost).not.toHaveBeenCalled();
  expect(onPublished).not.toHaveBeenCalled();
});

it('shows Posting… and blocks duplicate requests until the server confirms the post', async () => {
  let finish!: (response: Response) => void;
  const createPost = vi.fn((_request: RequestInit) => new Promise<Response>(resolve => { finish = resolve; }));
  const onPublished = vi.fn();
  sessionStorage.setItem(draftKey, JSON.stringify({ text: 'A little moon magic.', audience: 'public' }));
  mount(createPost, { onPublished });
  const field = screen.getByRole('textbox', { name: 'Your Post' });
  expect(field).toHaveValue('A little moon magic.');

  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  const posting = screen.getByRole('button', { name: 'Posting…' });
  expect(posting).toBeDisabled();
  expect(posting).toHaveAttribute('aria-busy', 'true');
  expect(field).toHaveAttribute('readonly');
  fireEvent.click(posting);
  fireEvent.submit(field.closest('form')!);
  expect(createPost).toHaveBeenCalledTimes(1);
  expect(onPublished).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(draftKey)).not.toBeNull();

  await act(async () => finish(Response.json({ id: 42 })));
  expect(onPublished).toHaveBeenCalledExactlyOnceWith(42, 'public');
  expect(sessionStorage.getItem(draftKey)).toBeNull();
  expect(createPost).toHaveBeenCalledTimes(1);
});

it('keeps the draft after an HTTP failure and allows a safe retry', async () => {
  const createPost = vi.fn(async (_request: RequestInit) => Response.json({ id: 42 }))
    .mockResolvedValueOnce(Response.json({ error: 'Please try again.' }, { status: 503 }));
  const onPublished = vi.fn();
  sessionStorage.setItem(draftKey, JSON.stringify({ text: 'Keep my words.', audience: 'public' }));
  mount(createPost, { onPublished });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Please try again.');
  expect(screen.getByRole('textbox', { name: 'Your Post' })).toHaveValue('Keep my words.');
  expect(screen.getByRole('textbox', { name: 'Your Post' })).not.toHaveAttribute('readonly');
  expect(onPublished).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(draftKey)).not.toBeNull();
  const retry = screen.getByRole('button', { name: 'Retry post' });
  expect(retry).toBeEnabled();
  fireEvent.click(retry);

  await waitFor(() => expect(onPublished).toHaveBeenCalledExactlyOnceWith(42, 'public'));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(sessionStorage.getItem(draftKey)).toBeNull();
  expect(createPost).toHaveBeenCalledTimes(2);
  const first = JSON.parse(createPost.mock.calls[0][0].body as string);
  const second = JSON.parse(createPost.mock.calls[1][0].body as string);
  expect(first.body).toBe('Keep my words.');
  expect(second.draftToken).toBe(first.draftToken);
});

it('does not confirm success when an HTTP success response has no created post ID', async () => {
  const createPost = vi.fn(async (_request: RequestInit) => Response.json({}));
  const onPublished = vi.fn();
  sessionStorage.setItem(draftKey, JSON.stringify({ text: 'Wait for a real post.', audience: 'public' }));
  mount(createPost, { onPublished });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t publish/i);
  expect(screen.getByRole('button', { name: 'Retry post' })).toBeEnabled();
  expect(screen.getByRole('textbox', { name: 'Your Post' })).toHaveValue('Wait for a real post.');
  expect(onPublished).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(draftKey)).not.toBeNull();
});

it('sends a standalone post straight to Home without a forum destination', async () => {
  const createPost = mount(undefined, { inline: false });
  fireEvent.change(screen.getByRole('textbox', { name: 'Your Post' }), { target: { value: 'A standalone post.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  expect(await screen.findByRole('heading', { name: 'Published 42 to /' })).toBeInTheDocument();
  expect(createPost).toHaveBeenCalledTimes(1);
  const payload = JSON.parse(createPost.mock.calls[0][0].body as string);
  expect(payload).toMatchObject({ type: 'spark', audience: 'public' });
  expect(payload).not.toHaveProperty('categoryId');
});

it('keeps a saved forum draft separate and posts it only inside the selected forum', async () => {
  sessionStorage.setItem(draftKey, JSON.stringify({ destination: 'moon', text: 'Members only' }));
  mount(undefined, { inline: false });
  expect(screen.getByRole('textbox', { name: 'Your Post' })).toHaveValue('');
  expect(screen.getByText('Public feed')).toBeVisible();
  expect(screen.queryByLabelText('Add a community')).toBeNull();
  cleanup();
  const post = mount(undefined, { inline: false }, false, '/community/new?kind=spark&forum=moon');
  expect(screen.getByRole('textbox', { name: 'Your Post' })).toHaveValue('Members only');
  fireEvent.click(await screen.findByRole('button', { name: 'Post to Moon' }));
  await screen.findByRole('heading', { name: 'Published to /community/moon' });
  expect(JSON.parse(post.mock.calls[0][0].body as string)).toMatchObject({ categoryId: 9, body: 'Members only' });
});

it.each(['restricted', 'coven'])('keeps a %s post off the public timeline', async audience => {
  mount(vi.fn(async () => Response.json({ id: 42, publiclyVisible: false })), { inline: false });
  if (audience === 'coven') fireEvent.change(screen.getByLabelText(/Audience/), { target: { value: 'coven' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Your Post' }), { target: { value: 'Private post' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await screen.findByRole('heading', { name: 'Published 42 to /community?view=following' });
});

it('keeps GIPHY available without upload storage and lets the member edit a caption after selecting a GIF', async () => {
  const createPost = mount(undefined, { onPublished: vi.fn() });
  const field = screen.getByRole('textbox', { name: 'Your Post' });
  fireEvent.change(field, { target: { value: 'Before choosing.' } });
  const choose = screen.getByRole('button', { name: 'Choose a GIF' });
  expect(choose).toBeEnabled();
  fireEvent.click(choose);
  fireEvent.click(screen.getByRole('button', { name: 'Select moon GIF' }));
  expect(createPost).not.toHaveBeenCalled();
  expect(field).toHaveValue('Before choosing.');
  expect(field).not.toHaveAttribute('readonly');
  expect(field).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Photos' })).toBeDisabled();
  fireEvent.change(field, { target: { value: 'My message with the moon GIF.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(createPost).toHaveBeenCalledTimes(1));
  expect(JSON.parse(createPost.mock.calls[0][0].body as string)).toMatchObject({
    body: 'My message with the moon GIF.', gifUrl: 'https://media.giphy.com/media/moon/giphy.gif', mediaIds: [],
  });
});

it('keeps text when removing a GIF and restores GIF and text when reopening the draft', async () => {
  const onClose = vi.fn();
  const onPublished = vi.fn();
  mount(undefined, { onClose, onPublished });
  fireEvent.change(screen.getByRole('textbox', { name: 'Your Post' }), { target: { value: 'Keep my message.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Choose a GIF' }));
  fireEvent.click(screen.getByRole('button', { name: 'Select moon GIF' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close composer' }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(JSON.parse(sessionStorage.getItem(draftKey)!)).toMatchObject({ text: 'Keep my message.', gifUrl: 'https://media.giphy.com/media/moon/giphy.gif' });
  cleanup();
  mount(undefined, { onPublished });
  expect(screen.getByRole('textbox', { name: 'Your Post' })).toHaveValue('Keep my message.');
  expect(screen.getByRole('img', { name: 'Member-selected animated GIF' })).toHaveAttribute('src', 'https://media.giphy.com/media/moon/giphy.gif');
  fireEvent.click(screen.getByRole('button', { name: 'Remove GIF' }));
  expect(screen.getByRole('textbox', { name: 'Your Post' })).toHaveValue('Keep my message.');
  expect(screen.queryByRole('img', { name: 'Member-selected animated GIF' })).not.toBeInTheDocument();
});

it('allows a GIF-only post but waits for an explicit Post action', async () => {
  const createPost = mount(undefined, { onPublished: vi.fn() });
  fireEvent.click(screen.getByRole('button', { name: 'Choose a GIF' }));
  fireEvent.click(screen.getByRole('button', { name: 'Select moon GIF' }));
  expect(createPost).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Post' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(createPost).toHaveBeenCalledTimes(1));
  expect(JSON.parse(createPost.mock.calls[0][0].body as string)).toMatchObject({ body: '', gifUrl: 'https://media.giphy.com/media/moon/giphy.gif' });
});

class UploadedRequest {
  upload: { onload?: () => void } = {};
  onload?: () => void;
  status = 201;
  response = {};
  open() {}
  setRequestHeader() {}
  abort() {}
  send() { queueMicrotask(() => { this.upload.onload?.(); this.onload?.(); }); }
}

it.each([
  { kind: 'photo', name: 'moon.png', type: 'image/png', input: 'image/' },
  { kind: 'video', name: 'moon.mp4', type: 'video/mp4', input: 'video/' },
])('keeps an editable message with a newly selected $kind and sends both together', async ({ kind, name, type, input }) => {
  vi.stubGlobal('XMLHttpRequest', UploadedRequest);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo-preview');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const createPost = mount(undefined, { onPublished: vi.fn() }, true);
  const field = screen.getByRole('textbox', { name: 'Your Post' });
  fireEvent.change(field, { target: { value: 'Words before attaching.' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Photos' })).toBeEnabled());
  const uploadInput = document.querySelector<HTMLInputElement>('input[type="file"][accept^="' + input + '"]')!;
  fireEvent.change(uploadInput, { target: { files: [new File(['media bytes'], name, { type })] } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Remove ' + name })).toBeEnabled());
  expect(createPost).not.toHaveBeenCalled();
  expect(field).toHaveValue('Words before attaching.');
  expect(screen.getByRole('button', { name: 'Choose a GIF' })).toBeDisabled();
  fireEvent.change(field, { target: { value: 'Words with my ' + kind + '.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(createPost).toHaveBeenCalledTimes(1));
  const payload = JSON.parse(createPost.mock.calls[0][0].body as string);
  expect(payload.body).toBe('Words with my ' + kind + '.');
  expect(payload.mediaIds).toHaveLength(1);
  expect(payload.gifUrl).toBeUndefined();
});

const readingCases: import('@/lib/spark-reading').SparkReading[] = [
  { type:'horoscope', sign:'Aries', date:'2026-12-01', headline:'A new day', body:'Reflect and begin again.' },
  { type:'tarot', spreadType:'one-card', includePositions:true, includeInterpretations:false, cards:[{cardId:'the-fool',reversed:false,displayOrder:0}] },
  { type:'runes', spread:'daily', stones:[{symbol:'ᚠ',reversed:false}] },
  { type:'natal', ascendant:22, houses:Array.from({length:12},(_,i)=>i*30), planets:Array.from({length:10},(_,i)=>i*30) },
  { type:'synastry', mode:'romantic', inner:Array.from({length:11},(_,i)=>i*30), outer:Array.from({length:11},(_,i)=>i*31) },
  { type:'planet', planet:'venus', sign:'Aries' },
  { type:'numerology', label:'Expression', number:11 },
  { type:'resource', path:'/spells/candle-ritual', title:'Candle ritual' },
];
it.each(readingCases)('publishes a $type result without requiring a caption', async reading => {
  const id = new URL(startSparkReadingDraft(reading), 'https://spellful.com').searchParams.get('reading')!;
  const onPublished = vi.fn();
  const post = mount(undefined, {readingDraft:id, inline:false, onPublished});
  await waitFor(()=>expect(screen.getByRole('button',{name:'Post'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'Post'}));
  await waitFor(()=>expect(onPublished).toHaveBeenCalledTimes(1));
  const body = JSON.parse(post.mock.calls[0][0].body as string);
  expect(body).toMatchObject({type:'spark',body:'',sparkReading:reading});
  expect(body.audience).toBe(reading.type==='resource'||reading.type==='horoscope'?'public':'coven');
  expect(loadSparkReadingDraft(id)).toBeNull();
});

it('keeps a share draft usable if the webview denies session storage', () => {
  const spy = vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('storage unavailable');});
  const reading = {type:'resource',title:'Moon Calendar',path:'/moon-calendar'} as const;
  const id = new URL(startSparkReadingDraft(reading),'https://spellful.com').searchParams.get('reading')!;
  expect(loadSparkReadingDraft(id)).toEqual(reading);
  spy.mockRestore();
  clearSparkReadingDraft(id);
  expect(loadSparkReadingDraft(id)).toBeNull();
});
