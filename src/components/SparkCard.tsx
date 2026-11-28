import { useReplies } from '@/hooks/useCommunityPost';
import InlineReplyList from './InlineReplyList';
import { ReplyGif } from './ReplyGif';
import { useSession } from '@/lib/auth/auth-client';
import FollowMember from './FollowMember';
import { useEffect, useRef, useState } from 'react';
import { CommunityPostBody } from './CommunityPostBody';
import { ReplyComposer, type ReplyTarget } from './CommunityReplyComposer';
import { sparkReplyPath } from '@/lib/spark-comments';
import { SparkReadingAttachment } from '@/components/SparkReadingAttachment';
import { topicPath } from '@/lib/spark-topics';
import { OriginalSparkCard, SparkMediaGallery } from '@/components/SparkMediaGallery';
import { SparkByline } from '@/components/SparkByline';
import { SparkCommentActions } from './SparkCommentActions';
import { Link, useNavigate } from 'react-router';
import { SparkActions } from '@/components/SparkActions';
import type { CommunityPost } from '@/hooks/useCommunity';

export default function SparkCard({ post, compact = false, canInteract = true, onFavorite, onSave }: { post: CommunityPost; compact?: boolean; canInteract?: boolean; onFavorite?: (value: { liked: boolean; likeCount: number }) => void; onSave?: (value: boolean) => void }) {
  const navigate = useNavigate();
  const source = post.originalSpark;
  const [replyChange, setReplyChange] = useState<Partial<{liked:boolean; likeCount:number; favorited:boolean; reshared:boolean}>>({});
  const {session} = useSession();
  const draft = typeof window !== 'undefined' ? window.history.state?.replyDraft : null;
  const returned = !!session && draft?.viewer === session.user.id && draft?.postId === post.id;
  const [target, setTarget] = useState<ReplyTarget | null>(returned ? draft.replyTo : null);
  const [compose, setCompose] = useState(returned);
  const thread = useReplies(compose ? post.id : null, 'chrono', session?.user.id);
  const [sent, setSent] = useState<number | null>(null);
  const [extra, setExtra] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  function reply(to: ReplyTarget | null) { setTarget(to); setCompose(true); }
  useEffect(() => {
    if (!compose || !field.current) return;
    const input = field.current;
    input.focus({preventScroll:true});
    const reveal = () => { if (document.activeElement === input) input.scrollIntoView({block:'nearest'}); };
    reveal();
    window.visualViewport?.addEventListener('resize',reveal);
    return () => window.visualViewport?.removeEventListener('resize',reveal);
  }, [compose, target]);
  const name = post.authorName ?? post.authorUsername ?? 'Member';
  const destination = `/community/post/${post.id}`;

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
      <SparkActions post={{...post, replyCount: (post.replyCount ?? 0) + extra}} onReply={!post.isLocked && post.canReply !== false ? () => reply(null) : undefined} cardAuthor={name} compact={compact} canInteract={canInteract} onFavorite={onFavorite} onSave={onSave} />}
      {!compose && !!post.replyPreviews?.length && <div className="feed-replies">{post.replyPreviews.map(r => <div key={r.id}>
        <Link to={sparkReplyPath(post.id,r.id)}><strong>{r.username ? '@' + r.username : r.name}</strong></Link>
        <div className="post-excerpt"><CommunityPostBody html={r.body}/></div>
        {r.gifUrl && <ReplyGif url={r.gifUrl} className="reply-preview-gif" />}
        {canInteract && !post.isLocked && post.canReply !== false && <button onClick={() => reply({id:r.id, authorName:r.name,authorUsername:r.username})}>Reply</button>}
      </div>)}</div>}
      {compose && <section className="inline-reply"><button className="reply-close" onClick={() => setCompose(false)} aria-label="Close reply">×</button>
        <InlineReplyList thread={thread} onReply={r=>reply(r)}/>
        <ReplyComposer postId={post.id} replyTo={target} sparkAuthor={post.authorUsername ? '@'+post.authorUsername : name}
          fieldRef={field} canFollowUp={false} isLocked={post.isLocked || post.canReply === false} onClear={() => setTarget(null)}
          onSubmitted={id => {setExtra(n => n+1);setSent(id ?? null);thread.reload();}} />
      </section>}
      {sent && <Link className="sent-reply" to={sparkReplyPath(post.id,sent)}>Reply posted · View in thread</Link>}
    </article>
  );
}
