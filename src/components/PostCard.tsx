import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { MapPin } from 'lucide-react';
import type { CommunityPost } from '@/hooks/useCommunity';
import type { CommunityPostDetail } from '@/hooks/useCommunityPost';
import { useSession } from '@/lib/auth/auth-client';
import { uploadedMediaUrl } from '@/lib/native-api';
import { topicPath } from '@/lib/spark-topics';
import { commentGifUrl, sparkReplyPath } from '@/lib/spark-comments';
import { SparkThreadAuthor } from './SparkThreadAuthor';
import { CommunityPostBody } from './CommunityPostBody';
import { SparkActions, SparkPostMenu } from './SparkActions';
import { SparkCommentActions } from './SparkCommentActions';
import { SparkReadingAttachment } from './SparkReadingAttachment';
import { OriginalSparkCard, PermalinkPhoto, SparkMediaGallery } from './SparkMediaGallery';
import { PermalinkMetadata } from './PermalinkAuthor';
import { ReplyGif } from './ReplyGif';
import { usePostReactions } from './PostReactions';
import FollowMember, { type FollowPosition } from './FollowMember';

type SharedProps = {
  canInteract?: boolean;
  onFavorite?: (value: { liked: boolean; likeCount: number }) => void;
  onSave?: (value: boolean) => void;
  onReshare?: (result: { reshared: boolean; reshareCount: number }) => void;
  onDeleted?: (id: number) => void;
  // Kept for existing SparkCard call sites.
  compact?: boolean;
  feedPosition?: () => FollowPosition;
};
type DetailProps = {
  variant: 'detail';
  post: CommunityPostDetail;
  menu: ReactNode;
  extra?: ReactNode;
  poll?: ReactNode;
  onReply: () => void;
  onShare: () => void;
  bookmark?: ReactNode;
};
type FeedProps = { variant?: 'feed'; post: CommunityPost };

// Measure with the real feed font and width, reserving space for the inline link.
const feedCharacters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function FeedSparkText({ text, destination, fromFeed }: { text: string; destination: string; fromFeed: { fromFeed: string } }) {
  const compact = text.replace(/\r\n?/g, '\n').replace(/\n[\t ]*(?:\n[\t ]*)+/g, '\n').trim();
  const body = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<{ source: string; text: string } | null>(null);
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    let disposed = false;
    let width = element.clientWidth;

    function measure() {
      if (disposed || !element) return;
      width = element.clientWidth;
      const probe = document.createElement('div');
      probe.className = 'unified-post-probe';
      probe.setAttribute('aria-hidden', 'true');
      element.appendChild(probe);
      try {
        probe.textContent = compact;
        if (probe.scrollHeight <= probe.clientHeight + 1) {
          setPreview(null);
          return;
        }

        const characters = Array.from(feedCharacters.segment(compact), entry => entry.segment);
        const suffix = document.createElement('span');
        suffix.className = 'unified-post-inline-more';
        suffix.textContent = '… more';
        // Find the longest prefix that fits alongside the actual link. Never split an emoji.
        let low = 0;
        let high = characters.length - 1;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          probe.replaceChildren(document.createTextNode(characters.slice(0, middle).join('').trimEnd() + ' '), suffix);
          if (probe.scrollHeight <= probe.clientHeight + 1) low = middle;
          else high = middle - 1;
        }
        let clipped = characters.slice(0, low).join('').trimEnd();
        // Prefer a nearby word boundary rather than leaving a word fragment.
        // Still allow a grapheme-safe split for very long or unspaced words.
        if (/[\p{L}\p{N}\p{M}]/u.test(characters[low - 1] ?? '') && /[\p{L}\p{N}\p{M}]/u.test(characters[low] ?? '')) {
          const boundary = clipped.search(/\s+\S*$/u);
          if (boundary > 0 && clipped.length - boundary <= 16) clipped = clipped.slice(0, boundary);
        }
        setPreview(previous => previous?.source === compact && previous.text === clipped
          ? previous : { source: compact, text: clipped });
      } finally {
        probe.remove();
      }
    }

    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      if (element.clientWidth !== width) measure();
    });
    observer?.observe(element);
    void document.fonts?.ready.then(measure);
    return () => { disposed = true; observer?.disconnect(); };
  }, [compact]);

  const clipped = preview?.source === compact ? preview : null;
  return <div ref={body} className="unified-post-body unified-post-feed-text">
    {(!clipped || clipped.text) && <Link to={destination} state={fromFeed} className="unified-post-text">{clipped ? clipped.text : compact}</Link>}
    {clipped && <> <Link className="unified-post-inline-more" to={destination} state={fromFeed}>… more</Link></>}
  </div>;
}

export default function PostCard(props: SharedProps & (FeedProps | DetailProps)) {
  const { post, canInteract = true, onFavorite, onSave, onDeleted, onReshare } = props;
  const detail = props.variant === 'detail';
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useSession();
  const source = post.originalSpark;
  const sharedPost = post.reshareOf && source?.actions ? source : null;
  const [deleted, setDeleted] = useState(false);
  const [replyChange, setReplyChange] = useState<Partial<{liked:boolean; likeCount:number; favorited:boolean; reshared:boolean}>>({});
  const reactions = usePostReactions(Boolean(!detail && canInteract && session && !post.reshareOf && !post.replyReshare));
  const name = post.authorName ?? post.authorUsername ?? 'Member';
  const locked = !!(post.isLocked || post.canReply === false || post.replyPolicy === 'closed');
  const destination = source && (post.reshareOf || post.replyReshare)
    ? source.replyId ? sparkReplyPath(source.id, source.replyId) : '/community/post/' + source.id
    : '/community/post/' + post.id;
  // Never carry post content or authorization decisions through navigation state.
  const fromFeed = { fromFeed: location.pathname + location.search };
  const openThread = (symbol?: string) => navigate(destination, {
    state: { ...fromFeed, ...(symbol ? { reaction: symbol, reactionViewer: session?.user.id } : {}) },
  });
  const captionRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const feedPost = props.variant === 'detail' ? null : props.post;
  const excerpt = props.variant === 'detail' ? props.post.body : feedPost?.preview;
  useEffect(() => {
    const element = captionRef.current;
    if (detail || post.type === 'spark' || !element) return;
    const measure = () => setOverflow(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [detail, post.type, post.title, excerpt]);

  if (deleted) return null;
  const content = post.type === 'spark'
    ? <CommunityPostBody text={post.title} permalink />
    : <>
      <h2 className="font-semibold">{detail ? post.title : <Link to={destination} state={fromFeed}>{post.title}</Link>}</h2>
      {excerpt && <CommunityPostBody html={excerpt} permalink />}
    </>;

  const count = sharedPost?.actions?.replyCount ?? post.replyCount ?? 0;
  const tags = post.tags?.split(',').map(tag => tag.trim()).filter(Boolean) ?? [];
  return <article {...reactions.events} id={detail ? 'post-' + post.id : undefined}
    tabIndex={detail ? -1 : undefined} data-feed-post-id={!detail ? post.id : undefined}
    data-post-variant={detail ? 'detail' : 'feed'} className="unified-post-row relative min-w-0 border-b border-border">
    {post.welcomePinned && <p className="text-xs text-primary">Pinned welcome</p>}
    <div className="unified-post-heading">
      <SparkThreadAuthor author={post} postRow />
      <SparkPostMenu onReact={reactions.show}
        post={sharedPost ? { id: sharedPost.id, audience: post.audience, userId: post.userId } : post}
        canInteract={canInteract} cardAuthor={name} threadMenu={detail ? props.menu : undefined}
        deletion={!detail && canInteract && session?.user.id === post.userId ? {
          id: post.id, onDeleted: () => { setDeleted(true); onDeleted?.(post.id); },
        } : undefined} />
    </div>
    <div className="unified-post-content">
      {(detail || feedPost?.authorFollowable) && <div className="unified-post-follow">
        <FollowMember author={post.userId} name={name} initial={feedPost?.authorFollowing} feedPosition={props.feedPosition} />
      </div>}
      {(post.categorySlug && (post.forumPost || post.type !== 'spark')) && <Link className="text-xs text-primary" to={'/community/' + post.categorySlug}>{post.categoryName ?? post.categorySlug}</Link>}
      {post.audience === 'coven' && <p className="text-xs text-muted-foreground">Coven only</p>}
      {(post.isPinned || post.isLocked || post.acceptedReplyId || post.type === 'question') && <p className="text-xs text-muted-foreground">
        {[post.type === 'question' && 'Question', post.acceptedReplyId && 'Solved', post.isPinned && 'Pinned', post.isLocked && 'Locked'].filter(Boolean).join(' · ')}
      </p>}
      {post.title || excerpt ? !detail && post.type === 'spark' ? <FeedSparkText text={post.title} destination={destination} fromFeed={fromFeed} /> : <>
        <div ref={captionRef} className={'unified-post-body' + (!detail ? ' unified-post-clamp' : '')}>{content}</div>
        {!detail && (overflow || (post.type !== 'spark' && (excerpt?.length ?? 0) >= 280)) &&
          <Link className="unified-post-more" to={destination} state={fromFeed}>… more</Link>}
      </> : null}
      {post.sparkReading && <SparkReadingAttachment reading={post.sparkReading} postId={post.id} />}
      {post.sparkMedia?.length ? <SparkMediaGallery media={post.sparkMedia} permalink lazy={!detail} />
        : post.imageUrl && (detail || /^https:\/\//i.test(post.imageUrl) || post.imageUrl.startsWith('/uploads/')) && (commentGifUrl(post.imageUrl) ? <ReplyGif url={post.imageUrl} className="post-gif" />
          : <PermalinkPhoto src={uploadedMediaUrl(post.imageUrl)} lazy={!detail} />)}
      {(post.reshareOf || post.replyReshare) && <p className="text-xs text-muted-foreground">Reshared by {name}</p>}
      {post.originalSparkId && <OriginalSparkCard spark={source} permalink={detail} />}
      {!detail && !post.forumPost && post.sparkTopic && <Link className="text-xs text-primary" to={topicPath(post.sparkTopic)}>{post.sparkTopic}</Link>}
      {post.type !== 'spark' && tags.length > 0 && <div className="flex flex-wrap gap-x-2 text-sm text-primary">
        {tags.map(tag => <Link key={tag} to={'/community/search?tag=' + encodeURIComponent(tag)}>#{tag}</Link>)}
      </div>}
      {post.postLocation && <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <MapPin size={13} className="shrink-0" aria-label="Post location" />{post.postLocation}
      </p>}
      {detail && <>
        {props.poll}
        <PermalinkMetadata post={props.post} />
        {/* A row of zeros makes a new conversation look abandoned, so only what has happened is counted. */}
        {(count > 0 || !!post.reshareCount || !!post.likeCount || !!post.viewCount) && <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground" aria-label="Engagement statistics">
          {count > 0 && <span>{count} {count === 1 ? 'reply' : 'replies'}</span>}
          {!!post.reshareCount && <span>{post.reshareCount} {post.reshareCount === 1 ? 'repost' : 'reposts'}</span>}
          {!!post.likeCount && <span>{post.likeCount} {post.likeCount === 1 ? 'like' : 'likes'}</span>}
          {!!post.viewCount && <span>{post.viewCount} {post.viewCount === 1 ? 'view' : 'views'}</span>}
        </p>}
        {props.extra}
      </>}
      {post.type !== 'spark' && !!post.likedBy?.length && <p className="text-xs text-muted-foreground">
        Liked by {post.likedBy.join(', ')}{post.likeCount > post.likedBy.length ? ' and ' + (post.likeCount - post.likedBy.length) + ' others' : ''}
      </p>}
      {post.replyReshare && source?.replyId && source.actions ? <SparkCommentActions
        reply={{id:source.replyId,postId:source.id,liked:source.actions.liked,likeCount:source.actions.likeCount,
          favorited:source.actions.saved,reshared:source.actions.reshared,...replyChange}} canInteract={canInteract} audience={post.audience ?? 'public'}
        allowReshares={source.allowReshares} locked={source.canReply === false} onReply={() => openThread()} onUpdate={update => {
          setReplyChange(update);
          if ((replyChange.reshared ?? source.actions?.reshared) && update.reshared === false && session?.user.id === post.userId) {
            setDeleted(true); onDeleted?.(post.id);
          }
        }}/>
        : <SparkActions unified post={sharedPost && source?.actions ? {
          id:source.id,audience:post.audience,allowReshares:source.allowReshares,liked:source.actions.liked,
          likeCount:source.actions.likeCount,replyCount:source.actions.replyCount,bookmarked:source.actions.saved,reshared:source.actions.reshared,
        } : post} canInteract={canInteract} onFavorite={onFavorite} onSave={onSave} onReshare={onReshare}
          onReply={detail ? undefined : () => openThread()}
          picker={reactions.show ? { open: reactions.open, close: reactions.close, reply: locked ? undefined : symbol => openThread(symbol) } : undefined}
          thread={detail ? { locked, onReply: props.onReply, onShare: props.onShare, bookmark: props.bookmark } : undefined} />}
      {!detail && count > 0 && <Link className="unified-post-more unified-post-replies-link" to={destination} state={fromFeed}>View {count === 1 ? '1 reply' : 'all ' + count + ' replies'}</Link>}
    </div>
  </article>;
}
