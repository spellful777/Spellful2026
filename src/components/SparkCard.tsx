import { usePostReactions } from './PostReactions';
import { MapPin } from 'lucide-react';
import FeedReplies from './FeedReplies';
import { SparkThreadAuthor } from './SparkThreadAuthor';
import { ReplyGif } from './ReplyGif';
import { useSession } from '@/lib/auth/auth-client';
import FollowMember, { type FollowPosition } from './FollowMember';
import { useEffect, useRef, useState } from 'react';
import { CommunityPostBody } from './CommunityPostBody';
import { type ReplyTarget } from './CommunityReplyComposer';
import { SparkReadingAttachment } from '@/components/SparkReadingAttachment';
import { topicPath } from '@/lib/spark-topics';
import { OriginalSparkCard, SparkMediaGallery } from '@/components/SparkMediaGallery';
import { SparkByline } from '@/components/SparkByline';
import { SparkCommentActions } from './SparkCommentActions';
import { Link, useNavigate } from 'react-router';
import { SparkActions, SparkPostMenu } from '@/components/SparkActions';
import { commentGifUrl, sparkReplyPath } from '@/lib/spark-comments';
import type { CommunityPost, FeedReply } from '@/hooks/useCommunity';

export default function SparkCard({ post, compact = false, canInteract = true, onFavorite, onSave, onDeleted, feedPosition }: { feedPosition?: () => FollowPosition; post: CommunityPost; compact?: boolean; canInteract?: boolean; onFavorite?: (value: { liked: boolean; likeCount: number }) => void; onSave?: (value: boolean) => void; onDeleted?: (id: number) => void }) {
  const navigate = useNavigate();
  const source = post.originalSpark;
  const [deleted, setDeleted] = useState(false);
  const sharedPost = post.reshareOf && source?.actions ? source : null;
  const [replyChange, setReplyChange] = useState<Partial<{liked:boolean; likeCount:number; favorited:boolean; reshared:boolean}>>({});
  const {session} = useSession();
  const draft = typeof window !== 'undefined' ? window.history.state?.replyDraft : null;
  const returned = !!session && draft?.viewer === session.user.id && draft?.postId === post.id;
  const [target, setTarget] = useState<ReplyTarget | null>(returned ? draft.replyTo : null);
  const [reaction, setReaction] = useState<string>();
  const reactions = usePostReactions(Boolean(canInteract && session && !post.reshareOf && !post.replyReshare));
  const [panel, setPanel] = useState(returned);
  const [focusInput, setFocusInput] = useState(returned);
  const opener = useRef<HTMLElement | null>(null);
  const [published, setPublished] = useState<FeedReply[]>([]);
  const [initialCount] = useState(post.replyCount ?? 0);
  const count = Math.max(post.replyCount ?? 0, initialCount + published.length);
  const preview = published[0] ?? post.replyPreviews?.at(-1);
  const name = post.authorName ?? post.authorUsername ?? 'Member';
  const destination = `/community/post/${post.id}`;
  const photoFirst = !post.sparkReading && (!!post.imageUrl || !!post.sparkMedia?.length);
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const captionRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const element = captionRef.current;
    if (!element || expanded) return;
    const measure = () => setOverflow(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, post.title]);
  const caption = post.title && <div className="feed-caption">
    <Link ref={captionRef} to={destination} data-expanded={expanded} className="spark-text">{post.title}</Link>
    {(overflow || expanded) && <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'more'}</button>}
  </div>;
  function openReplies(to: ReplyTarget | null = null, focus = false, symbol?: string) {
    setReaction(symbol);
    opener.current = document.activeElement as HTMLElement;
    setTarget(to); setFocusInput(focus); setPanel(true);
  }
  function closeReplies(restoreFocus = true) {
    setPanel(false); setTarget(null);
    if (returned) window.history.replaceState({...window.history.state, replyDraft: undefined}, '');
    if (restoreFocus) requestAnimationFrame(() => opener.current?.focus({preventScroll:true}));
  }

  if (deleted) return null;
  return (
    <article {...reactions.events} data-feed-post-id={post.id} className={compact ? 'timeline-spark timeline-spark-compact' : 'timeline-spark'}>
      {post.welcomePinned && <p className="pb-1 text-xs text-primary">Pinned welcome</p>}
      <div className="spark-heading">
        <SparkByline author={post} createdAt={post.createdAt} stacked={compact} community={(post.forumPost || post.type !== 'spark') && post.categorySlug ? {slug:post.categorySlug, name:post.categoryName || post.categorySlug} : undefined} />
        {compact && post.authorFollowable && <FollowMember feedPosition={feedPosition} author={post.userId} name={name} initial={post.authorFollowing} />}
      </div>
      <SparkPostMenu onReact={reactions.show} post={sharedPost ? { id: sharedPost.id, audience: post.audience, userId: post.userId } : post} canInteract={canInteract} cardAuthor={name}
        deletion={canInteract && session && session.user.id === post.userId ? {
          id: post.id,
          onDeleted: () => { setDeleted(true); onDeleted?.(post.id); },
        } : undefined} />
      {post.postLocation && <p className="flex items-center gap-1 break-words text-xs text-muted-foreground"><MapPin size={13} className="shrink-0" aria-label="Post location" />{post.postLocation}</p>}
      {!photoFirst && caption}
      {!post.sparkMedia?.length && post.imageUrl && /^https:\/\//i.test(post.imageUrl) && (
          commentGifUrl(post.imageUrl) ? <ReplyGif url={post.imageUrl} className="post-gif" />
            : <Link data-post-photo to={destination} aria-label="Open photo Post"><img src={post.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="mt-2 aspect-video w-full rounded-lg object-cover" /></Link>
      )}
      {!post.forumPost && post.sparkTopic && <Link className="inline-flex min-h-8 items-center text-xs text-primary" to={topicPath(post.sparkTopic)}>{post.sparkTopic}</Link>}
      <SparkMediaGallery media={post.sparkMedia} />
      {photoFirst && caption}
      {post.sparkReading && <SparkReadingAttachment reading={post.sparkReading} postId={post.id} />}
      {(post.reshareOf || post.replyReshare) && <p className="text-xs text-muted-foreground">Reshared by {name}</p>}
      {post.originalSparkId && <OriginalSparkCard spark={post.originalSpark} />}
      {post.type !== 'spark' && post.preview && <div className="post-excerpt"><CommunityPostBody html={post.preview} /></div>}
      {post.replyReshare && source?.replyId && source.actions ? <SparkCommentActions
        reply={{id:source.replyId,postId:source.id,liked:source.actions.liked,likeCount:source.actions.likeCount,
          favorited:source.actions.saved,reshared:source.actions.reshared,...replyChange}} canInteract={canInteract} audience={post.audience ?? 'public'} allowReshares={source.allowReshares} locked={source.canReply === false}
        onReply={() => navigate(sparkReplyPath(source.id,source.replyId!))} onUpdate={update => {
          setReplyChange(update);
          if ((replyChange.reshared ?? source.actions?.reshared) && update.reshared === false && session?.user.id === post.userId) {
            setDeleted(true); onDeleted?.(post.id);
          }
        }}/>
        : post.reshareOf && source?.actions ? <SparkActions post={{id:source.id,audience:post.audience,allowReshares:source.allowReshares,liked:source.actions.liked,
          likeCount:source.actions.likeCount,replyCount:source.actions.replyCount,bookmarked:source.actions.saved,reshared:source.actions.reshared}}
          canInteract={canInteract} /> :
      <SparkActions picker={reactions.show ? {
        open: reactions.open,
        close: reactions.close,
        reply: !post.isLocked && post.replyPolicy !== 'closed' && post.canReply !== false
          ? symbol => openReplies(null, true, symbol) : undefined,
      } : undefined} post={{...post, replyCount: count}} onReply={() => openReplies(null, canInteract && !post.isLocked && post.canReply !== false)} canInteract={canInteract} onFavorite={onFavorite} onSave={onSave} />}
      {preview && <div className="feed-thread-reply">
        <SparkThreadAuthor author={{userId:preview.userId, authorName:preview.name, authorOfficial:preview.authorOfficial, authorUsername:preview.username,
          authorImage:preview.image, authorFrame:preview.authorFrame, authorPreset:preview.authorPreset, createdAt:preview.createdAt}}/>
        <div className="feed-reply-body"><CommunityPostBody html={preview.body} autoLink/>
          <SparkMediaGallery media={preview.sparkMedia} reply />
          {preview.gifUrl && <ReplyGif url={preview.gifUrl} className="reply-preview-gif"/>}
          {canInteract && !post.isLocked && post.canReply !== false && <button onClick={() => openReplies({id:preview.id, authorName:preview.name, authorUsername:preview.username}, true)}>Reply</button>}
        </div>
      </div>}
      {count > 0 && <button className="more-feed-replies" onClick={() => openReplies()}>View {count === 1 ? '1 reply' : `all ${count} replies`}</button>}
      {panel && <FeedReplies initialReaction={reaction} post={post} viewer={canInteract ? session?.user.id : undefined} target={target} setTarget={setTarget}
        focusInput={focusInput} close={closeReplies} onPosted={item => setPublished(old => old.some(r => r.id === item.id) ? old : [item,...old])}/>}
    </article>
  );
}
