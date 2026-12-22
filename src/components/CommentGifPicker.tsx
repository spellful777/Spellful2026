import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import poweredByGiphy from '@/assets/powered-by-giphy.png';
import { commentGifUrl } from '@/lib/spark-comments';
import { apiOrigin } from '@/lib/native-api';

const pageSize = 24;
type GalleryFailure = 'sign_in_required' | 'configuration_unavailable' | 'rate_limited' | 'provider_unavailable' | 'connection_failed';
class GalleryError extends Error {
  constructor(readonly reason: GalleryFailure) { super(reason); }
}
type Rendition = { url?: string };
type ProviderGif = {
  id: string;
  title?: string;
  images: { original?: Rendition; fixed_width?: Rendition; fixed_width_still?: Rendition };
};
type GiphyPage = { data: ProviderGif[]; pagination: { offset: number; count: number; total_count: number } };

// The runtime configuration is authoritative. A key embedded in an older client
// build must never override a hosting configuration change or disconnection.
async function galleryFetch(url: string, options: RequestInit, signal: AbortSignal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', cancel, { once: true });
  const timeout = window.setTimeout(cancel, 15_000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new GalleryError('connection_failed');
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}

async function readKey(signal: AbortSignal): Promise<string> {
  const response = await galleryFetch(apiOrigin + '/api/community/gif-gallery', {
    credentials: 'include', cache: 'no-store',
  }, signal);
  if (response.status === 401) throw new GalleryError('sign_in_required');
  if (!response.ok) throw new GalleryError('configuration_unavailable');
  const config = await response.json().catch(() => null);
  const key = typeof config?.browserKey === 'string' ? config.browserKey.trim() : '';
  if (!key) throw new GalleryError('configuration_unavailable');
  return key;
}

async function fetchGifs(key: string, term: string, offset: number, signal: AbortSignal) {
  const params = new URLSearchParams({ api_key: key, rating: 'pg', limit: String(pageSize), offset: String(offset) });
  if (term) params.set('q', term);
  const response = await galleryFetch('https://api.giphy.com/v1/gifs/' + (term ? 'search' : 'trending') + '?' + params, {
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
  }, signal);
  if (response.status === 429) throw new GalleryError('rate_limited');
  if (!response.ok) throw new GalleryError('provider_unavailable');
  const page = await response.json().catch(() => null) as GiphyPage | null;
  if (!page || !Array.isArray(page.data) || !page.pagination ||
      ![page.pagination.offset, page.pagination.count, page.pagination.total_count]
        .every(value => Number.isSafeInteger(value) && value >= 0)) {
    throw new GalleryError('provider_unavailable');
  }
  const { data, pagination } = page;
  const gifs = data.flatMap(item => {
    if (!item || typeof item.id !== 'string' || !item.images) return [];
    const preview = commentGifUrl(item.images.fixed_width?.url) || commentGifUrl(item.images.original?.url);
    if (!preview) return [];
    return [{
      id: item.id, title: typeof item.title === 'string' && item.title ? item.title : 'GIF',
      url: commentGifUrl(item.images.original?.url) || preview, preview,
      still: commentGifUrl(item.images.fixed_width_still?.url),
    }];
  });
  const end = pagination.offset + pagination.count;
  return { gifs, next: pagination.count > 0 && end < pagination.total_count && end <= 4999 ? end : undefined };
}

function failureMessage(error: unknown) {
  const reason = error instanceof GalleryError ? error.reason : 'provider_unavailable';
  if (reason === 'sign_in_required') return 'Sign in again to choose a GIF.';
  if (reason === 'rate_limited') return 'GIPHY is busy. Try again shortly.';
  if (reason === 'connection_failed') return 'Couldn’t connect to GIPHY. Check your connection and try again.';
  return 'GIPHY is temporarily unavailable. Please try again.';
}

export function CommentGifPicker({ id, onPick }: { id: string; onPick: (url: string) => void }) {
  const [input, setInput] = useState('');
  const [term, setTerm] = useState('');
  const text = input.trim();
  useEffect(() => {
    if (!text) { setTerm(''); return; }
    const timer = window.setTimeout(() => setTerm(text), 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  const config = useQuery({
    queryKey: ['coven-giphy-config'], queryFn: ({ signal }) => readKey(signal),
    staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  const connected = config.isSuccess && !!config.data && !config.isFetching;
  const gallery = useInfiniteQuery({
    // A fresh runtime response also refreshes failed galleries after a key change.
    // The public provider key itself is kept out of query identifiers and logs.
    queryKey: ['coven-giphy-gallery', term, config.dataUpdatedAt], enabled: connected && term === text,
    initialPageParam: 0, queryFn: ({ signal, pageParam }) => fetchGifs(config.data!, term, pageParam, signal),
    getNextPageParam: page => page.next, retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  const gifs = connected && term === text ? gallery.data?.pages.flatMap(page => page.gifs) ?? [] : [];
  const failed = !config.isFetching && (config.isError || (gallery.isError && !gallery.isFetchNextPageError));
  // Always reload hosting configuration first, including after a provider error.
  const retry = () => void config.refetch();

  return <section id={id} aria-label="GIF picker" className="mt-2 space-y-2 rounded-xl border border-border bg-popover p-2">
    <label className="flex items-center gap-2 rounded-lg bg-background px-3 text-muted-foreground">
      <Search aria-hidden="true" size={16} className="shrink-0" />
      <input aria-label="Search GIPHY" placeholder="Search GIPHY" maxLength={60} value={input}
        onChange={event => setInput(event.target.value)} className="min-h-11 w-full min-w-0 bg-transparent text-base text-foreground" />
    </label>
    {failed ? <div role="status" className="flex items-center justify-between gap-2 px-1 text-sm">
      <span>{failureMessage(config.error || gallery.error)}</span><button type="button" className="min-h-11 text-primary" onClick={retry}>Retry</button>
    </div> : gifs.length > 0 ? <div key={term} className="max-h-56 overflow-y-auto overscroll-contain" onScroll={event => {
      const el = event.currentTarget;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 32 && gallery.hasNextPage && !gallery.isFetching && !gallery.isFetchNextPageError) {
        void gallery.fetchNextPage({ cancelRefetch: false });
      }
    }}>
      <div className="grid grid-cols-3 gap-1">
        {gifs.map((gif, index) => <button key={gif.id + '-' + index} type="button" aria-label={'Select ' + gif.title} onClick={() => onPick(gif.url)}
          className="relative aspect-square min-h-11 overflow-hidden rounded-md bg-background">
          <picture>
            {gif.still && <source media="(prefers-reduced-motion: reduce)" srcSet={gif.still} />}
            <img alt="" src={gif.preview} className="block h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
          </picture>
        </button>)}
      </div>
      {gallery.hasNextPage && <button type="button" className="min-h-11 w-full text-sm text-primary" disabled={gallery.isFetchingNextPage}
        onClick={() => gallery.isFetchNextPageError ? retry() : void gallery.fetchNextPage({ cancelRefetch: false })}>
        {gallery.isFetchNextPageError ? 'Retry loading more GIFs' : gallery.isFetchingNextPage ? 'Loading…' : 'More GIFs'}
      </button>}
    </div> : <p role="status" className="px-1 py-2 text-sm text-muted-foreground">
      {config.isFetching || gallery.isPending || text !== term ? 'Loading GIFs…' : 'No GIFs found. Try another search.'}
    </p>}
    <img src={poweredByGiphy} alt="Powered by GIPHY" className="h-auto w-[100px]" />
  </section>;
}
