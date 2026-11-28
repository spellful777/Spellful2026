import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import poweredByGiphy from '@/assets/powered-by-giphy.png';
import { commentGifUrl } from '@/lib/spark-comments';

const pageSize = 24;
const buildKey = import.meta.env.VITE_GIPHY_API_KEY?.trim();
type Rendition = { url?: string };
type ProviderGif = {
  id: string;
  title?: string;
  images: { original?: Rendition; fixed_width?: Rendition; fixed_width_still?: Rendition };
};
type GiphyPage = { data: ProviderGif[]; pagination: { offset: number; count: number; total_count: number } };

async function readKey(signal: AbortSignal): Promise<string> {
  const response = await fetch('/api/community/gif-gallery', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Gallery configuration unavailable');
  const { browserKey } = await response.json();
  const key = browserKey || buildKey;
  if (!key) throw new Error('Gallery not connected');
  return key;
}

async function fetchGifs(key: string, term: string, offset: number, signal: AbortSignal) {
  const params = new URLSearchParams({ api_key: key, rating: 'pg', limit: String(pageSize), offset: String(offset) });
  if (term) params.set('q', term);
  const response = await fetch('https://api.giphy.com/v1/gifs/' + (term ? 'search' : 'trending') + '?' + params, {
    signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('Gallery request failed');
  const { data, pagination }: GiphyPage = await response.json();
  const gifs = data.flatMap(item => {
    const preview = commentGifUrl(item.images.fixed_width?.url) || commentGifUrl(item.images.original?.url);
    if (!preview) return [];
    return [{
      id: item.id, title: item.title || 'GIF',
      url: commentGifUrl(item.images.original?.url) || preview, preview,
      still: commentGifUrl(item.images.fixed_width_still?.url),
    }];
  });
  const end = pagination.offset + pagination.count;
  return { gifs, next: pagination.count > 0 && end < pagination.total_count && end <= 4999 ? end : undefined };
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
  const gallery = useInfiniteQuery({
    queryKey: ['coven-giphy-gallery', term], enabled: !!config.data && term === text,
    initialPageParam: 0, queryFn: ({ signal, pageParam }) => fetchGifs(config.data!, term, pageParam, signal),
    getNextPageParam: page => page.next, retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  const gifs = term === text ? gallery.data?.pages.flatMap(page => page.gifs) ?? [] : [];
  const failed = config.isError || (gallery.isError && !gallery.isFetchNextPageError);
  const retry = () => config.isError ? void config.refetch() : void gallery.refetch();

  return <section id={id} aria-label="GIF picker" className="mt-2 space-y-2 rounded-xl border border-border bg-popover p-2">
    <label className="flex items-center gap-2 rounded-lg bg-background px-3 text-muted-foreground">
      <Search aria-hidden="true" size={16} className="shrink-0" />
      <input aria-label="Search GIPHY" placeholder="Search GIPHY" maxLength={60} value={input}
        onChange={event => setInput(event.target.value)} className="min-h-11 w-full min-w-0 bg-transparent text-base text-foreground" />
    </label>
    {failed ? <div role="status" className="flex items-center justify-between gap-2 px-1 text-sm">
      <span>GIPHY is unavailable right now.</span><button type="button" className="min-h-11 text-primary" onClick={retry}>Retry</button>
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
        onClick={() => void gallery.fetchNextPage({ cancelRefetch: false })}>
        {gallery.isFetchNextPageError ? 'Retry loading more GIFs' : gallery.isFetchingNextPage ? 'Loading…' : 'More GIFs'}
      </button>}
    </div> : <p role="status" className="px-1 py-2 text-sm text-muted-foreground">
      {gallery.isPending || text !== term ? 'Loading GIFs…' : 'No GIFs found. Try another search.'}
    </p>}
    <img src={poweredByGiphy} alt="Powered by GIPHY" className="h-auto w-[100px]" />
  </section>;
}
