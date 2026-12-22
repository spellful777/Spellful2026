import { isGifAttachment } from '@/lib/spark-comments';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight, Heart, MessageCircle, Layers } from 'lucide-react';
import { SparkByline } from './SparkByline';
import SparkHeartButton from './SparkHeartButton';
import { SparkReadingAttachment } from './SparkReadingAttachment';
import { SparkMediaGallery, OriginalSparkCard } from './SparkMediaGallery';
import { ReplyComposer, type ReplyTarget } from './CommunityReplyComposer';
import InlineReplyList from './InlineReplyList';
import { CommunityPostBody } from './CommunityPostBody';
import { useReplies } from '@/hooks/useCommunityPost';
import type { CommunityPost } from '@/hooks/useCommunity';
import { topicPath } from '@/lib/spark-topics';
import { projectTarot } from '@/lib/shared-reading';
import type { SparkReading } from '@/lib/spark-reading';

function readingTitle(reading: SparkReading) {
  switch (reading.type) {
    case 'tarot': return projectTarot(reading)?.map(card => card.name).join(' · ') || 'Tarot spread';
    case 'horoscope': return reading.headline;
    case 'natal': return 'Natal chart wheel';
    case 'numerology': return reading.label + ' ' + reading.number;
    case 'planet': return reading.planet + ' in ' + reading.sign;
    case 'runes': return reading.stones.map(stone => stone.symbol).join(' · ');
  }
}

export default function ExploreConversation({post, viewer, onThread}: { post: CommunityPost; viewer?: string; onThread:(open:boolean)=>void }) {
  const [expanded, setExpanded] = useState(false);
  const [thread, setThread] = useState(false);
  const [count, setCount] = useState(post.replyCount);
  const [target, setTarget] = useState<ReplyTarget | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const replies = useReplies(thread ? post.id : null, 'chrono', viewer);
  const path = '/community/post/' + post.id;
  const canReply = !post.isLocked && post.canReply !== false;
  const long = post.title.length > 145 || post.title.split('\n').length > 3;
  const excerpt = long && !expanded ? Array.from(post.title.split('\n').slice(0,3).join('\n')).slice(0,145).join('').trimEnd() + '…' : post.title;
  const reading = post.sparkReading;
  useLayoutEffect(() => {
    if (!thread || !field.current) return;
    const input = field.current;
    input.focus({preventScroll: true});
    const reveal = () => { if(document.activeElement === input) input.scrollIntoView({block:'nearest'}); };
    reveal();
    window.visualViewport?.addEventListener('resize', reveal);
    return () => window.visualViewport?.removeEventListener('resize', reveal);
  }, [thread, target]);
  return <article className="explore-conversation">
    <header><SparkByline author={post} createdAt={post.createdAt} stacked />
      {post.sparkTopic ? <Link className="explore-topic" to={topicPath(post.sparkTopic)}>{post.sparkTopic}</Link>
        : (post.forumPost || post.type !== 'spark') && post.categorySlug && <Link className="explore-topic" to={'/community/'+post.categorySlug}>{post.categoryName}</Link>}
    </header>
    {post.title && <p className="explore-post-text"><Link to={path}>{excerpt}</Link></p>}
    {long && <button className="explore-text-action" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Read more'}</button>}
    {post.type !== 'spark' && post.preview && <div className="line-clamp-2"><CommunityPostBody html={post.preview}/></div>}
    {reading && <details className="explore-reading"><summary><Layers size={20} aria-hidden="true"/>
      <span><strong>{readingTitle(reading)}</strong><small>Shared {reading.type === 'planet' || reading.type === 'natal' ? 'astrology' : reading.type} reading</small></span><ChevronRight size={16}/></summary>
      <SparkReadingAttachment reading={reading} postId={post.id}/></details>}
    {!!post.sparkMedia?.length && <div className="explore-media"><SparkMediaGallery media={post.sparkMedia}/></div>}
    {!post.sparkMedia?.length && post.imageUrl?.startsWith('https://') && !isGifAttachment(post.imageUrl) && <Link to={path}><img className="explore-photo" src={post.imageUrl} alt="Photo shared with this post" loading="lazy" referrerPolicy="no-referrer"/></Link>}
    {post.originalSparkId && <details className="explore-reading"><summary>View shared post <ChevronRight size={16}/></summary><OriginalSparkCard spark={post.originalSpark}/></details>}
    <div className="explore-actions">
      <button aria-expanded={thread} aria-controls="explore-replies" onClick={() => { setThread(!thread); onThread(!thread); }}><MessageCircle size={18}/>{count ? count + (count === 1 ? ' reply' : ' replies') : 'Reply'}</button>
      {viewer ? <SparkHeartButton postId={post.id} regularLike liked={post.liked} likeCount={post.likeCount}/> :
        <Link to="/login?redirect=%2Fexplore" aria-label={'Sign in to like, ' + post.likeCount + ' likes'}><Heart size={17}/>{post.likeCount}</Link>}
    </div>
    {thread && <section className="explore-replies" id="explore-replies" aria-label="Replies">
      <InlineReplyList thread={replies} post={post} viewer={viewer} onReply={viewer && canReply ? setTarget : undefined}
        onQuote={() => { setThread(false); onThread(false); setTarget(null); }}/>
      {viewer && canReply ? <ReplyComposer postId={post.id} replyTo={target} sparkAuthor={post.authorUsername ? '@'+post.authorUsername : post.authorName || 'Member'}
        isLocked={false} canFollowUp={false} fieldRef={field} onClose={()=>{setThread(false); onThread(false);setTarget(null);}} onClear={()=>setTarget(null)} onSubmitted={() => {setCount(n=>n+1); replies.reload();}}/> :
        canReply ? <Link className="explore-text-action" to="/login?redirect=%2Fexplore">Sign in to reply</Link> : <p>Replies are limited for this post.</p>}
    </section>}
  </article>;
}
