import { useReplies } from '@/hooks/useCommunityPost';
import { SparkThreadAuthor } from './SparkThreadAuthor';
import { ReplyGif } from './ReplyGif';
import { useSession } from '@/lib/auth/auth-client';
import FollowMember from './FollowMember';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CommunityPostBody } from './CommunityPostBody';
import { ReplyComposer, type ReplyTarget } from './CommunityReplyComposer';
import { SparkReadingAttachment } from '@/components/SparkReadingAttachment';
import { topicPath } from '@/lib/spark-topics';
import { OriginalSparkCard, SparkMediaGallery } from '@/components/SparkMediaGallery';
import { SparkByline } from '@/components/SparkByline';
import { SparkCommentActions } from './SparkCommentActions';
import { Link, useNavigate } from 'react-router';
import { SparkActions } from '@/components/SparkActions';
import { sparkReplyPath } from '@/lib/spark-comments';
import type { CommunityPost, FeedReply } from '@/hooks/useCommunity';

export default function SparkCard({ post, compact = false, canInteract = true, onFavorite, onSave }: { post: CommunityPost; compact?: boolean; canInteract?: boolean; onFavorite?: (value: { liked: boolean; likeCount: number }) => void; onSave?: (value: boolean) => void }) {
  const navigate = useNavigate();
  const source = post.originalSpark;
  const [replyChange, setReplyChange] = useState<Partial<{liked:boolean; likeCount:number; favorited:boolean; reshared:boolean}>>({});
  const {session} = useSession();
  const draft = typeof window !== 'undefined' ? window.history.state?.replyDraft : null;
  const returned = !!session && draft?.viewer === session.user.id && draft?.postId === post.id;
  const [target, setTarget] = useState<ReplyTarget | null>(returned ? draft.replyTo : null);
  const [compose, setCompose] = useState(returned);
  const [allReplies, setAllReplies] = useState(false);
  const thread = useReplies(allReplies ? post.id : null, 'chrono', session?.user.id);
  const [published, setPublished] = useState<FeedReply[]>([]);
  const [initialCount] = useState(post.replyCount ?? 0);
  const count = Math.max(post.replyCount ?? 0, initialCount + published.length);
  const field = useRef<HTMLTextAreaElement>(null);
  function reply(to: ReplyTarget | null) { setTarget(to); setCompose(true); }
  useEffect(() => {
    if (!compose || !field.current) return;
    const input = field.current;
    input.focus({preventScroll:true});
    const reveal = () => {
      if (document.activeElement !== input) return;
      input.scrollIntoView({block:'nearest'});
      const viewport = window.visualViewport;
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
      const bar = document.querySelector('nav[aria-label="Mobile bottom navigation"]')?.getBoundingClientRect();
      const edge = bar?.height ? Math.min(bottom, bar.top) : bottom;
      const offset = input.getBoundingClientRect().bottom + 8 - edge;
      if (offset > 0) window.scrollBy({top:offset, behavior:'instant'});
    };
    reveal();
    window.visualViewport?.addEventListener('resize',reveal);
    return () => window.visualViewport?.removeEventListener('resize',reveal);
  }, [compose, target]);
  const name = post.authorName ?? post.authorUsername ?? 'Member';
  const destination = `/community/post/${post.id}`;

  function closeReply() {
    setCompose(false);
    setTarget(null);
    if (returned) window.history.replaceState({...window.history.state, replyDraft: undefined}, '');
  }
  const editor = compose && <ReplyComposer key={target?.id ?? 'root'} postId={post.id} replyTo={target}
    sparkAuthor={post.authorUsername ? '@' + post.authorUsername : name} fieldRef={field}
    canFollowUp={false} isLocked={post.isLocked || post.canReply === false} onClose={closeReply} onClear={closeReply}
    onSubmitted={(_id, reply) => { if (reply) setPublished(items => items.some(item => item.id === reply.id) ? items : [reply, ...items]); }}/>;
  const visible = new Map<number, FeedReply>();
  for (const reply of post.replyPreviews ?? []) visible.set(reply.id, reply);
  if (allReplies) for (const r of thread.replies) visible.set(r.id, {
    id:r.id, parentId:r.parentId, name:r.authorName, username:r.authorUsername, image:r.authorImage,
    createdAt:r.createdAt, body:r.body, gifUrl:r.gifUrl ?? null,
  });
  for (const reply of published) visible.set(reply.id, reply);
  const rows = [...visible.values()].sort((a,b) => b.id - a.id);
  function renderReplies(parent: number | null, depth = 0): ReactNode {
    return rows.filter(r => (r.parentId && visible.has(r.parentId) ? r.parentId : null) === parent).map(r =>
      <div className="feed-thread-reply" data-reply-id={r.id} data-nested={depth > 0} key={r.id}>
        <SparkThreadAuthor author={{authorName:r.name, authorUsername:r.username, authorImage:r.image, createdAt:r.createdAt}}/>
        <div className="feed-reply-body"><CommunityPostBody html={r.body} autoLink/>
          {r.gifUrl && <ReplyGif url={r.gifUrl} className="reply-preview-gif"/>}
          {canInteract && !post.isLocked && post.canReply !== false && <button onClick={() => reply({id:r.id, authorName:r.name, authorUsername:r.username})}>Reply</button>}
        </div>
        {target?.id === r.id && editor}
        {renderReplies(r.id, depth + 1)}
      </div>);
  }

  return (
    <article data-feed-post-id={post.id} className={compact ? 'timeline-spark timeline-spark-compact' : 'timeline-spark'}>
      {post.welcomePinned && <p className="pb-1 text-xs text-primary">Pinned welcome</p>}
      <div className="spark-heading">
        <SparkByline author={post} createdAt={post.createdAt} stacked={compact} />
        {compact && post.authorFollowable && <FollowMember author={post.userId} name={name} initial={post.authorFollowing} />}
      </div>
      {(post.forumPost || post.type !== 'spark') && post.categorySlug && <Link className="forum-tag" to={'/community/' + post.categorySlug}>{post.categoryName}</Link>}
      <Link to={destination} className="spark-text">
        {post.title}
      </Link>
      {!post.sparkMedia?.length && post.imageUrl && /^https:\/\//i.test(post.imageUrl) && (
          <Link to={destination} aria-label="Open photo Post"><img src={post.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="mt-2 aspect-video w-full rounded-lg object-cover" /></Link>
      )}
      {!post.forumPost && post.sparkTopic && <Link className="inline-flex min-h-8 items-center text-xs text-primary" to={topicPath(post.sparkTopic)}>{post.sparkTopic}</Link>}
      <SparkMediaGallery media={post.sparkMedia} />
      {post.sparkReading && <SparkReadingAttachment reading={post.sparkReading} postId={post.id} />}
      {(post.reshareOf || post.replyReshare) && <p className="text-xs text-muted-foreground">Reshared by {name}</p>}
      {post.originalSparkId && <OriginalSparkCard spark={post.originalSpark} />}
      {post.type !== 'spark' && post.preview && <div className="post-excerpt"><CommunityPostBody html={post.preview} /></div>}
      {post.replyReshare && source?.replyId && source.actions ? <SparkCommentActions
        reply={{id:source.replyId,postId:source.id,liked:source.actions.liked,likeCount:source.actions.likeCount,
          favorited:source.actions.saved,reshared:source.actions.reshared,...replyChange}} canInteract={canInteract} audience={post.audience ?? 'public'} allowReshares={source.allowReshares} locked={source.canReply === false}
        onReply={() => navigate(sparkReplyPath(source.id,source.replyId!))} onUpdate={setReplyChange}/>
        : post.reshareOf && source?.actions ? <SparkActions post={{id:source.id,audience:post.audience,allowReshares:source.allowReshares,liked:source.actions.liked,
          likeCount:source.actions.likeCount,replyCount:source.actions.replyCount,bookmarked:source.actions.saved,reshared:source.actions.reshared}}
          canInteract={canInteract} cardAuthor={source.authorName ?? 'Member'} compact={compact} /> :
      <SparkActions post={{...post, replyCount: count}} onReply={!post.isLocked && post.canReply !== false ? () => reply(null) : undefined} cardAuthor={name} compact={compact} canInteract={canInteract} onFavorite={onFavorite} onSave={onSave} />}
      {!target && editor}
      {renderReplies(null)}
      {allReplies && thread.error ? <button className="more-feed-replies" onClick={thread.reload}>Retry loading replies</button> :
        !allReplies && count > visible.size && <button className="more-feed-replies" onClick={() => setAllReplies(true)}>View all {count} replies</button>}
      {allReplies && thread.loading && <span role="status">Loading replies…</span>}
    </article>
  );
}
