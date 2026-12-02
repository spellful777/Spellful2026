import { useEffect, useState } from 'react';
import { reactionByUrl } from '@/lib/reaction-gifs';
import { CANDLELIGHT_GIF, commentGifUrl } from '@/lib/spark-comments';

export function ReplyGif({ url, className = 'spark-comment-gif' }: { url: string; className?: string }) {
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const pref = window.matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => setPlaying(!pref.matches);
    changed(); pref.addEventListener('change', changed);
    return () => pref.removeEventListener('change', changed);
  }, [url]);
  if (!commentGifUrl(url)) return null;
  const candle = url === CANDLELIGHT_GIF;
  const reaction = reactionByUrl.get(url);
  const description = reaction?.title ?? (candle ? 'Flickering candlelight' : 'Member-selected animated GIF');
  const still = reaction?.still ?? (candle ? '/assets/media/candlelight-still.png' : undefined);
  return <figure className={'reply-gif ' + className}>
    {playing || still ? <img style={reaction ? { objectFit: 'contain' } : undefined} src={playing ? url : still} alt={description} width="160" height="90" loading="lazy" referrerPolicy="no-referrer"/> : <span>{description}</span>}
    <button type="button" onClick={() => setPlaying(!playing)} aria-label={(playing ? 'Pause ' : 'Play ') + description}>{playing ? 'Pause' : 'Play'} GIF</button>
  </figure>;
}
