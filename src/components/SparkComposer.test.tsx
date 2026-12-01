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

import SparkComposer from './SparkComposer';
import { startSparkReadingDraft, loadSparkReadingDraft } from '@/lib/spark-reading-draft';
import { horoscopeSnapshot, type SparkReading } from '@/lib/spark-reading';
import { generateDailyHoroscope } from '@/lib/horoscope-engine';
import { SparkReadingAttachment } from './SparkReadingAttachment';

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
  return <h1>Published post: {location.pathname}</h1>;
}

function mount(
  createPost = vi.fn(async (_request: RequestInit) => Response.json({ id: 42 })),
  props: ComponentProps<typeof SparkComposer> = {},
  uploadsEnabled = false,
) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, request?: RequestInit) => {
    const url = new URL(String(input), window.location.href).pathname;
    if (url === '/api/community/posts' && request?.method === 'POST') return createPost(request);
    if (url === '/api/community/categories') return Response.json([]);
    if (url === '/api/account/privacy-settings') return Response.json({ settings: { commentGifsEnabled: true } });
    if (url === '/api/community/spark-media/config') {
      return Response.json({ enabled: uploadsEnabled, photos: 4, photoBytes: 10485760, videoBytes: 52428800, videoSeconds: 30 });
    }
    if (url.includes('/api/community/spark-media/') && request?.method === 'DELETE') return Response.json({});
    throw new Error('Unexpected composer request: ' + url);
  }));
  render(<MemoryRouter initialEntries={['/community?compose=1']}>
    <Routes>
      <Route path="/community/post/:id" element={<PostDestination />} />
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

it('preserves standalone navigation to the confirmed post', async () => {
  const createPost = mount(undefined, { inline: false });
  fireEvent.change(screen.getByRole('textbox', { name: 'Your Post' }), { target: { value: 'A standalone post.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  expect(await screen.findByRole('heading', { name: 'Published post: /community/post/42' })).toBeInTheDocument();
  expect(createPost).toHaveBeenCalledTimes(1);
});

it('restores the caption from a legacy GIF draft without sending the attachment', async () => {
  sessionStorage.setItem(draftKey, JSON.stringify({ text: 'Keep my message.', gifUrl: 'https://example.test/moon.gif' }));
  const createPost = mount(undefined, { onPublished: vi.fn() });
  expect(screen.getByRole('textbox', { name: 'Your Post' })).toHaveValue('Keep my message.');
  expect(screen.queryByRole('button', { name: /GIF/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(createPost).toHaveBeenCalledOnce());
  const payload = JSON.parse(createPost.mock.calls[0][0].body as string);
  expect(payload.body).toBe('Keep my message.');
  expect(payload).not.toHaveProperty('gifUrl');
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
  expect(screen.queryByRole('button', { name: /GIF/i })).not.toBeInTheDocument();
  fireEvent.change(field, { target: { value: 'Words with my ' + kind + '.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(createPost).toHaveBeenCalledTimes(1));
  const payload = JSON.parse(createPost.mock.calls[0][0].body as string);
  expect(payload.body).toBe('Words with my ' + kind + '.');
  expect(payload.mediaIds).toHaveLength(1);
  expect(payload.gifUrl).toBeUndefined();
});

const natalFixture: SparkReading = {
  type: 'natal', ascendant: 22,
  houses: Array.from({ length: 12 }, (_, index) => index * 30),
  planets: Array.from({ length: 10 }, (_, index) => index * 32),
};
const readingCases: { reading: SparkReading; topic: string; audience: 'public' | 'coven'; caption: string }[] = [
  { reading: horoscopeSnapshot(generateDailyHoroscope('Aries', '2026-12-01', 'Leo', 'Virgo')), topic: 'Astrology', audience: 'public', caption: 'Today’s reading resonated with me.' },
  { reading: { type: 'tarot', spreadType: 'one-card', cards: [{ cardId: 'the-fool', reversed: true, displayOrder: 0 }], includePositions: true, includeInterpretations: false }, topic: 'Tarot', audience: 'coven', caption: '' },
  { reading: natalFixture, topic: 'Astrology', audience: 'coven', caption: 'My natal chart.' },
];

it.each(readingCases)('publishes a $reading.type result with its topic and chosen audience', async ({ reading, topic, audience, caption }) => {
  const path = startSparkReadingDraft(reading);
  const id = new URL(path, 'https://spellful.com').searchParams.get('reading')!;
  const onPublished = vi.fn();
  const createPost = mount(undefined, { inline: false, readingDraft: id, onPublished });
  const field = await screen.findByRole('textbox', { name: 'Your Post' });
  fireEvent.change(field, { target: { value: caption } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Audience' }), { target: { value: audience } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Post' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(onPublished).toHaveBeenCalledExactlyOnceWith(42, audience));
  const payload = JSON.parse(createPost.mock.calls[0][0].body as string);
  expect(payload).toMatchObject({ type: 'spark', body: caption, audience, sparkTopic: topic, sparkReading: reading, mediaIds: [] });
  expect(payload.sparkReading).not.toHaveProperty('birthDate');
  expect(payload.sparkReading).not.toHaveProperty('birthTime');
  expect(payload.sparkReading).not.toHaveProperty('moonContext');
  expect(payload.sparkReading).not.toHaveProperty('question');
  expect(createPost).toHaveBeenCalledOnce();
  expect(loadSparkReadingDraft(id)).toBeNull();
});

it('still confirms a successful reading post when browser storage cleanup fails', async () => {
  const path = startSparkReadingDraft(readingCases[0].reading);
  const id = new URL(path, 'https://spellful.com').searchParams.get('reading')!;
  const onPublished = vi.fn();
  const createPost = mount(undefined, { inline: false, readingDraft: id, onPublished });
  await screen.findByRole('textbox', { name: 'Your Post' });
  const blocked = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('Storage disabled'); });
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(onPublished).toHaveBeenCalledExactlyOnceWith(42, 'coven'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(createPost).toHaveBeenCalledOnce();
  } finally { blocked.mockRestore(); }
});

it('renders the natal wheel from the received post without requesting a separate protected image', async () => {
  render(<SparkReadingAttachment reading={natalFixture} postId={42} />);
  const img = await screen.findByAltText('Natal chart wheel showing zodiac signs, houses, and planet placements');
  expect(img.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
  const svg = decodeURIComponent(img.getAttribute('src')!.split(',')[1]);
  expect(svg).toContain('<title>Aries</title>');
  expect(svg.replace(/href="[^"]*"/g, '')).not.toMatch(/birthDate|birthTime|birthplace|latitude|longitude/);
});
