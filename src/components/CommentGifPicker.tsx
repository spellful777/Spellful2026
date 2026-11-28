import { useState, type FormEvent } from 'react';
import { CANDLELIGHT_GIF, commentGifUrl } from '@/lib/spark-comments';

type Gif = { url: string; title: string };
export function CommentGifPicker({ onPick, onCancel }: { onPick: (url: string) => void; onCancel: () => void }) {
  const key = import.meta.env.VITE_GIPHY_API_KEY;
  const [query, setQuery] = useState('');
  const [link, setLink] = useState('');
  const [results, setResults] = useState<Gif[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const [searched, setSearched] = useState(false);
  const candle = {url: CANDLELIGHT_GIF, title: 'candlelight GIF'};
  async function search(event?: FormEvent) {
    event?.preventDefault();
    if (loading) return;
    setSearched(true);
    const local = 'flickering candlelight flame ritual'.includes(query.trim().toLowerCase()) ? [candle] : [];
    if (!key || !query.trim()) { setResults(local); setStatus(local.length ? '' : 'No GIFs found.'); return; }
    setLoading(true);
    setStatus('');
    try {
      const params = new URLSearchParams({ api_key: key, q: query, rating: 'pg', limit: '12' });
      const response = await fetch('https://api.giphy.com/v1/gifs/search?' + params);
      if (!response.ok) throw Error();
      const body = await response.json() as { data: { title: string; images?: { fixed_width?: { url: string } } }[] };
      const found = body.data.flatMap(item => {
        const url = commentGifUrl(item.images?.fixed_width?.url);
        return url ? [{ url, title: item.title || 'GIF' }] : [];
      });
      setResults([...local, ...found]);
      if (!local.length && !found.length) setStatus('No GIFs found.');
    } catch { setStatus('GIF search is unavailable. You can paste a GIF link below.'); }
    finally { setLoading(false); }
  }

  const valid = commentGifUrl(link);
  return <div className="space-y-2 pb-2">
    <div className="flex justify-between"><strong>Choose a GIF</strong><button type="button" className="min-h-11" onClick={onCancel}>Cancel</button></div>
    <>
      <form onSubmit={search} className="flex gap-2">
        <input aria-label="Search GIFs" className="min-w-0 flex-1 rounded border border-border bg-background px-2" maxLength={60}
          value={query} onChange={event => setQuery(event.target.value)} placeholder="Search GIFs" />
        <button className="min-h-11 px-2 text-sm text-primary" disabled={loading}>Search</button>
      </form>
      {key && <p className="text-xs text-muted-foreground">Powered by GIPHY</p>}
      {loading && <p role="status" className="text-xs">Searching…</p>}
      {status && <p role="status" className="text-xs">{status} {status.includes('unavailable') && <button onClick={() => search()}>Retry</button>}</p>}
      {(!searched || !!results.length) && <div className="grid max-h-44 grid-cols-3 gap-1 overflow-y-auto">
        {(searched ? results : [candle]).map(gif => <button type="button" key={gif.url} aria-label={'Attach ' + gif.title} onClick={() => onPick(gif.url)}>
          <img alt="" src={gif.url === CANDLELIGHT_GIF ? '/assets/media/candlelight-still.png' : gif.url} className="aspect-square w-full rounded object-cover" loading="lazy" referrerPolicy="no-referrer" />
        </button>)}
      </div>}
    </>
    <div className="flex flex-wrap gap-2">
      <input aria-label="GIF link" className="min-w-0 flex-1 rounded border border-border bg-background px-2"
        placeholder="Paste a GIPHY or Tenor link" value={link} onChange={event => setLink(event.target.value)} />
      <button type="button" className="min-h-11 px-2 text-sm text-primary disabled:opacity-50" disabled={!valid}
        onClick={() => { if (valid) onPick(valid); }}>Attach GIF</button>
    </div>
  </div>;
}
