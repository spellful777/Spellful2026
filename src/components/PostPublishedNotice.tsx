import { CircleCheck, X } from 'lucide-react';
import { Link } from 'react-router';
import type { PublishedAudience } from '@/lib/community-navigation';

/** A confirmed receipt stays available until dismissed or a new draft starts. */
export default function PostPublishedNotice({ postId, audience, onDismiss }: {
  postId: number;
  audience: PublishedAudience;
  onDismiss: () => void;
}) {
  return <section className="feed-published" aria-label="Post confirmation">
    <div className="feed-published-message" role="status" aria-atomic="true">
      <CircleCheck size={24} aria-hidden="true" />
      <strong>{audience === 'coven' ? 'Shared with your Coven' :
        audience === 'restricted' ? 'Posted with limited visibility' : 'Posted to the public feed'}</strong>
    </div>
    <Link to={'/community/post/' + postId}>View post</Link>
    <button type="button" aria-label="Dismiss post confirmation" onClick={onDismiss}>
      <X size={18} aria-hidden="true" />
    </button>
  </section>;
}
