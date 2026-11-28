import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { reactionGifs, type ReactionGif } from '@/lib/reaction-gifs';
import { commentGifUrl } from '@/lib/spark-comments';

const providerKey = import.meta.env.VITE_GIPHY_API_KEY?.trim();

type ProviderGif = {
  id: string;
  title?: string;
  images?: { fixed_width?: { url?: string }; fixed_width_still?: { url?: string } };
};

export function CommentGifPicker({ id, onPick }: { id: string; onPick: (url: string) => void }) {
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<{ term: string; gifs: ReactionGif[] } | null>(null);
  const term = query.trim().toLowerCase();

  useEffect(() => {
    if (!providerKey) return;
    const controller = new AbortController();
    async function load() {
      const params = new URLSearchParams({ api_key: providerKey, rating: 'pg', limit: '18' });
      if (term) params.set('q', term);
      const endpoint = term ? 'search' : 'trending';
      try {
        const response = await fetch('https://api.giphy.com/v1/gifs/' + endpoint + '?' + params, { signal: controller.signal });
        if (!response.ok) throw new Error('GIF request failed');
        const body: { data: ProviderGif[] } = await response.json();
        const seen = new Set<string>();
        const gifs: ReactionGif[] = [];
        for (const gif of body.data) {
          const url = commentGifUrl(gif.images?.fixed_width?.url);
          if (!url || seen.has(url)) continue;
          seen.add(url);
          gifs.push({ url, title: gif.title || 'Animated reaction', still: commentGifUrl(gif.images?.fixed_width_still?.url) || undefined });
        }
        if (!controller.signal.aborted) setRemote({ term, gifs });
      } catch {
        if (!controller.signal.aborted) setRemote({ term, gifs: [] });
      }
    }
    const timer = window.setTimeout(load, term ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [term]);

  const providerGifs = remote?.term === term ? remote.gifs : [];
  const local = reactionGifs.filter(gif => term.split(/\s+/).every(word => (gif.title + ' ' + gif.keywords).toLowerCase().includes(word)));
  const gifs = providerGifs.length ? providerGifs : local;
  const waiting = providerKey && remote?.term !== term;

  return <section id={id} aria-label="GIF picker" className="mt-2 space-y-2 rounded-xl border border-border bg-popover p-2">
    <label className="flex items-center gap-2 rounded-lg bg-background px-3 text-muted-foreground">
      <Search aria-hidden="true" size={16} className="shrink-0" />
      <input aria-label="Search GIFs" placeholder="Search GIFs" maxLength={60} value={query}
        onChange={event => setQuery(event.target.value)} className="min-h-11 w-full min-w-0 bg-transparent text-base text-foreground" />
    </label>
    {gifs.length > 0 ? <div className="grid max-h-56 grid-cols-3 gap-1 overflow-y-auto">
      {gifs.map(gif => <button key={gif.url} type="button" aria-label={'Select ' + gif.title} onClick={() => onPick(gif.url)}
        className="relative aspect-square min-h-11 overflow-hidden rounded-md bg-background">
        <picture>
          {gif.still && <source media="(prefers-reduced-motion: reduce)" srcSet={gif.still} />}
          <img alt="" src={gif.url} className="block h-full w-full object-contain" loading="lazy" referrerPolicy="no-referrer" />
        </picture>
      </button>)}
    </div> : <p role="status" className="px-1 py-2 text-sm text-muted-foreground">{waiting ? 'Searching…' : 'No GIFs found. Try another word.'}</p>}
    {gifs.length > 0 && <small className="block text-muted-foreground">{providerGifs.length ? 'Powered by GIPHY' :
      <a className="underline" href="/assets/media/reactions/credits.txt" target="_blank" rel="noreferrer">Animated emoji by Google</a>}</small>}
  </section>;
}
