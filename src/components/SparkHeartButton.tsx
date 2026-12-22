import { feel, useSensory } from '@/lib/sensory';
import { PostReactions, type ReactionPicker } from './PostReactions';
import { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';

interface Reaction {
  liked: boolean;
  likeCount: number;
}

interface SparkHeartButtonProps extends Reaction {
  postId: number;
  onChanged?: (reaction: Reaction) => void;
  regularLike?: boolean;
  showZero?: boolean;
  picker?: ReactionPicker;
}

export default function SparkHeartButton({ postId, liked, likeCount, onChanged, picker, showZero, regularLike = false }: SparkHeartButtonProps) {
  const heart = useRef<SVGSVGElement>(null);
  const { animations } = useSensory();
  const [reaction, setReaction] = useState<Reaction>({ liked, likeCount });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setReaction({ liked, likeCount });
    setPending(false);
    setError(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [liked, likeCount, postId]);

  async function toggleHeart() {
    if (pending || active.current) return;
    const request = new AbortController();
    active.current = request;
    const previous = reaction;
    const next = {
      liked: !previous.liked,
      likeCount: Math.max(0, previous.likeCount + (previous.liked ? -1 : 1)),
    };
    setReaction(next);
    setPending(true);
    setError(false);

    try {
      const response = await fetch(`/api/community/posts/${postId}/like`, {
        method: 'POST', signal: request.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ liked: next.liked }),
      });
      if (!response.ok) throw new Error('Heart update failed');
      const result: { liked: boolean; likeCount?: number } = await response.json();
      if (request.signal.aborted) return;
      if (typeof result.liked !== 'boolean') throw new Error('Missing like state');
      const confirmed = { liked: result.liked, likeCount: result.likeCount ?? next.likeCount };
      setReaction(confirmed);
      if (!previous.liked && confirmed.liked) {
        feel('like');
        if (animations) heart.current?.animate?.(
          [1, 1.24, 1.04, 1.16, 1].map(scale => ({ transform: 'scale(' + scale + ')' })),
          { duration: 390, easing: 'ease-out' }
        );
      }
      onChanged?.(confirmed);
    } catch {
      if (request.signal.aborted) return;
      setReaction(previous);
      setError(true);
    } finally {
      if (active.current === request) { active.current = null; setPending(false); }
    }
  }

  return (
    <span className="relative z-10 inline-flex">
      <button
        type="button"
        aria-label={`${regularLike ? reaction.liked ? 'Unlike' : 'Like' : reaction.liked ? 'Remove Spark from Favorites' : 'Favorite Spark'}, ${reaction.likeCount} total`}
        aria-pressed={reaction.liked}
        aria-disabled={pending}
        onClick={toggleHeart}
        className={`coven-press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 transition-colors focus-visible:outline focus-visible:outline-primary ${
          reaction.liked ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-primary'
        }`}
      >
        <Heart ref={heart} className={`size-4 ${reaction.liked ? 'fill-current' : ''}`} aria-hidden="true" />
        <span aria-hidden="true">{showZero ? reaction.likeCount : reaction.likeCount || ''}</span>
      </button>
      {picker && <PostReactions picker={picker} liked={reaction.liked} pending={pending} toggle={toggleHeart} />}
      {error && <span role="status" className="text-xs text-foreground">Couldn’t update your heart. Try again.</span>}
    </span>
  );
}
