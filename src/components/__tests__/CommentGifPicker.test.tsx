import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterAll, afterEach, expect, it, vi } from 'vitest';

vi.hoisted(() => { vi.stubEnv('VITE_GIPHY_API_KEY', 'fixture-bundled-value'); });
vi.mock('@/lib/native-api', () => ({ apiOrigin: 'https://spellful.com' }));
import { CommentGifPicker } from '../CommentGifPicker';

const configUrl = 'https://spellful.com/api/community/gif-gallery';
const gifUrl = 'https://media.giphy.com/media/fixture/giphy.gif';
const clients: QueryClient[] = [];
const providerPage = () => Response.json({
  data: [{ id: 'fixture', title: 'Moon magic', images: {
    original: { url: gifUrl },
    fixed_width: { url: 'https://media2.giphy.com/media/fixture/200w.gif' },
    fixed_width_still: { url: 'https://media2.giphy.com/media/fixture/200w_s.gif' },
  } }],
  pagination: { offset: 0, count: 1, total_count: 1 },
});

function mount(onPick = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><CommentGifPicker id="reply-gifs" onPick={onPick} /></QueryClientProvider>);
  return { client, onPick };
}

afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  vi.unstubAllGlobals();
});
afterAll(() => { vi.unstubAllEnvs(); });

it('loads runtime configuration with credentials and chooses a GIPHY result for a reply', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => String(input) === configUrl
    ? Response.json({ browserKey: 'fixture-runtime-key' }) : providerPage());
  vi.stubGlobal('fetch', fetcher);
  const { onPick, client } = mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Select Moon magic' }));
  expect(onPick).toHaveBeenCalledWith(gifUrl);
  expect(fetcher).toHaveBeenNthCalledWith(1, configUrl,
    expect.objectContaining({ credentials: 'include', cache: 'no-store', signal: expect.any(AbortSignal) }));
  const [url, options] = fetcher.mock.calls[1] as unknown as [string, RequestInit];
  expect(new URL(url).origin).toBe('https://api.giphy.com');
  expect(new URL(url).pathname).toBe('/v1/gifs/trending');
  expect(new URL(url).searchParams.get('rating')).toBe('pg');
  expect(options).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  expect(JSON.stringify(client.getQueryCache().getAll().map(query => query.queryKey))).not.toContain('fixture-runtime-key');
  expect(screen.getByAltText('Powered by GIPHY')).toBeInTheDocument();
});

it('reloads hosting configuration after a rejected provider key and preserves the reply search', async () => {
  let configReads = 0;
  const searches: { key: string | null; term: string | null }[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) === configUrl) return Response.json({ browserKey: ++configReads === 1 ? 'fixture-old-key' : 'fixture-new-key' });
    const url = new URL(String(input));
    if (url.pathname === '/v1/gifs/trending') return providerPage();
    const key = url.searchParams.get('api_key');
    searches.push({ key, term: url.searchParams.get('q') });
    return key === 'fixture-old-key' ? Response.json({ message: 'upstream-private-detail' }, { status: 403 }) : providerPage();
  });
  vi.stubGlobal('fetch', fetcher);
  mount();
  await screen.findByRole('button', { name: 'Select Moon magic' });
  fireEvent.change(screen.getByRole('textbox', { name: 'Search GIPHY' }), { target: { value: '  lunar owl  ' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Retry', exact: true }));
  await screen.findByRole('button', { name: 'Select Moon magic' });
  expect(configReads).toBe(2);
  expect(searches).toEqual([{ key: 'fixture-old-key', term: 'lunar owl' }, { key: 'fixture-new-key', term: 'lunar owl' }]);
  expect(screen.getByRole('textbox', { name: 'Search GIPHY' })).toHaveValue('  lunar owl  ');
  expect(screen.queryByText('upstream-private-detail')).not.toBeInTheDocument();
});

it('retries a transient provider failure even when the runtime key has not changed', async () => {
  let providerReads = 0;
  const fetcher = vi.fn(async (input: RequestInfo | URL) => String(input) === configUrl
    ? Response.json({ browserKey: 'fixture-same-key' })
    : ++providerReads === 1 ? new Response('', { status: 502 }) : providerPage());
  vi.stubGlobal('fetch', fetcher);
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Retry', exact: true }));
  await screen.findByRole('button', { name: 'Select Moon magic' });
  expect(fetcher.mock.calls.filter(([url]) => url === configUrl)).toHaveLength(2);
  expect(providerReads).toBe(2);
});

it('ignores a bundled key when hosting has no key and does not substitute a built-in gallery', async () => {
  expect(import.meta.env.VITE_GIPHY_API_KEY).toBe('fixture-bundled-value');
  const fetcher = vi.fn(async (input: RequestInfo | URL) => String(input) === configUrl
    ? Response.json({ browserKey: '' }) : providerPage());
  vi.stubGlobal('fetch', fetcher);
  mount();
  await screen.findByText('GIPHY is temporarily unavailable. Please try again.');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: /^Select / })).not.toBeInTheDocument();
});

it('explains an expired member session without calling GIPHY', async () => {
  const fetcher = vi.fn(async () => new Response('', { status: 401 }));
  vi.stubGlobal('fetch', fetcher);
  mount();
  await screen.findByText('Sign in again to choose a GIF.');
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('reports provider rate limits without displaying upstream response details', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input) === configUrl
    ? Response.json({ browserKey: 'fixture-key' })
    : Response.json({ message: 'upstream-private-detail' }, { status: 429 })));
  mount();
  await screen.findByText('GIPHY is busy. Try again shortly.');
  expect(screen.queryByText('upstream-private-detail')).not.toBeInTheDocument();
});

it('reports malformed provider results instead of crashing or accepting arbitrary media', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input) === configUrl
    ? Response.json({ browserKey: 'fixture-key' }) : Response.json({ data: {}, pagination: null })));
  mount();
  await screen.findByText('GIPHY is temporarily unavailable. Please try again.');
  expect(screen.queryByRole('button', { name: /^Select / })).not.toBeInTheDocument();
});

it('searches GIPHY with the trimmed reply search and retains the content rating', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => String(input) === configUrl
    ? Response.json({ browserKey: 'fixture-key' }) : providerPage());
  vi.stubGlobal('fetch', fetcher);
  mount();
  await screen.findByRole('button', { name: 'Select Moon magic' });
  fireEvent.change(screen.getByRole('textbox', { name: 'Search GIPHY' }), { target: { value: '  moon magic  ' } });
  await waitFor(() => {
    const urls = fetcher.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.some(url => url.pathname === '/v1/gifs/search' && url.searchParams.get('q') === 'moon magic' &&
      url.searchParams.get('rating') === 'pg')).toBe(true);
  });
});
