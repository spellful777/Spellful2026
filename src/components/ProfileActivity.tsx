import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import { SparkMediaGallery } from '@/components/SparkMediaGallery';
import { useEffect, useState } from 'react';
import { RelatedPeople } from './PeopleDiscovery';
import { ReplyGif } from './ReplyGif';
import { SparkCommentActions } from './SparkCommentActions';
import { Link, useNavigate } from 'react-router';
import { Play } from 'lucide-react';
import { SparkByline, type SparkAuthor } from '@/components/SparkByline';
import SparkCard from '@/components/SparkCard';
import { CommunityPostBody } from '@/components/CommunityPostBody';
import { bridgePrimary, bridgeSecondary } from './ToolBridge';
import { PUBLIC_COMPOSE } from '@/lib/community-navigation';
import { sparkReplyPath } from '@/lib/spark-comments';
import { sparkMediaPath } from '@/lib/spark-media';
import type { CommunityPost } from '@/hooks/useCommunity';

export type ProfileTab = 'sparks' | 'replies' | 'media' | 'about';
type Post = CommunityPost & { featured?: boolean };
type Reply = { id: number; postId: number; body: string; originalAuthor: string | null; originalName: string | null; originalAuthorOfficial?: boolean; originalText: string; createdAt: string | null; gifUrl?: string; sparkMedia?:Post['sparkMedia']; liked:boolean; likeCount:number; reshared:boolean; favorited:boolean; allowReshares?:boolean; canReply?:boolean; audience:string };
type MediaItem = {key:number; postId:number; replyId?:number; gifUrl?:string; imageUrl?:string; sparkMedia?:Post['sparkMedia']};
type Page = { posts?: Post[]; replies?: Reply[]; media?:MediaItem[]; next?: number | string | null };

export function ProfileActivity({ endpoint, tab, preview, canInteract, author, discoveryViewer, isOwn = false, onReplies }: {
  isOwn?: boolean; onReplies?: () => void;
  discoveryViewer?:string; endpoint: string; tab: Exclude<ProfileTab, 'about'>; preview?: string | null; canInteract: boolean; author: SparkAuthor;
}) {
  const [page, setPage] = useState<Page | null>(null);
  const navigate = useNavigate();
  const [cursor, setCursor] = useState<number | string>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ activity: tab });
    if (preview) params.set('preview', preview);
    if (cursor) params.set('before', String(cursor));
    setLoading(true);
    setError(false);
    fetch(`${endpoint}?${params}`, { signal: controller.signal })
      .then(response => { if (!response.ok) throw Error(); return response.json() as Promise<Page>; })
      .then(next => {
        if (!controller.signal.aborted) setPage(current => cursor ? {
          ...next, posts: [...(current?.posts ?? []), ...(next.posts ?? []).filter(post => !current?.posts?.some(existing => existing.id === post.id))],
          media: [...(current?.media ?? []), ...(next.media ?? []).filter(item => !current?.media?.some(existing => existing.key === item.key))],
          replies: [...(current?.replies ?? []), ...(next.replies ?? [])],
        } : next);
      }).catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [endpoint, tab, preview, cursor, retry]);

  const media = (page?.media ?? []).flatMap(item => {
    const to = item.replyId ? sparkReplyPath(item.postId,item.replyId) : '/community/post/' + item.postId;
    const gif = item.gifUrl;
    const files = item.sparkMedia?.map(file => ({src:sparkMediaPath(file.id,file.kind==='video'), label:file.kind})) ?? [];
    if (gif) files.push({src:gif, label:'photo'});
    else if (!files.length && item.imageUrl && /^https:\/\//i.test(item.imageUrl)) files.push({src:item.imageUrl,label:'photo'});
    return files.map((file,i) => ({...file, key:item.key+'-'+i, label:gif && gif === file.src ? 'GIF reply' : file.label, to}));
  });
  const empty = tab === 'media' ? !media.length : tab === 'replies' ? !page?.replies?.length : !page?.posts?.length;

  return <div className="profile-activity" aria-busy={loading}>
    {tab === 'sparks' && page?.posts?.map(post => <div key={post.id}>
      {post.featured && <p className="profile-feature-label">Featured Post</p>}
      <SparkCard post={post} canInteract={canInteract} />
      {!preview && author.userId && post.audience === 'public' && post.id===page.posts?.find(p=>p.audience==='public')?.id &&
        <RelatedPeople source={author.userId} viewer={discoveryViewer}/>}
    </div>)}
    {tab === 'replies' && page?.replies?.map(reply => <article key={reply.id} className="profile-reply">
      <SparkByline author={author} createdAt={reply.createdAt} />
      <div className="profile-reply-thread">
        <Link className="text-sm text-muted-foreground" to={sparkReplyPath(reply.postId, reply.id)}>
          Replying to a Post by {reply.originalAuthor ? '@' + reply.originalAuthor : reply.originalName ?? 'a member'}
        </Link>
        <CommunityPostBody html={reply.body} />
        <SparkMediaGallery media={reply.sparkMedia} reply />
        {reply.gifUrl && <ReplyGif url={reply.gifUrl} />}
        <Link to={`/community/post/${reply.postId}`} className="profile-reply-original">
          <strong>{reply.originalName || reply.originalAuthor || 'Member'}<OfficialAccountBadge official={reply.originalAuthorOfficial} /></strong>
          {reply.originalAuthor && <small> @{reply.originalAuthor}</small>}
          <blockquote>{reply.originalText}</blockquote>
        </Link>
      </div>
      <SparkCommentActions reply={reply} audience={reply.audience} allowReshares={reply.allowReshares} locked={reply.canReply === false} canInteract={canInteract} onReply={() => navigate(sparkReplyPath(reply.postId,reply.id))}
        onUpdate={update => setPage(prev => prev && ({...prev, replies:prev.replies?.map(item => item.id === reply.id ? {...item, ...update} : item)}))}/>
    </article>)}
    {tab === 'media' && <div className="profile-media-grid">
      {media.map(item => <Link key={item.key} to={item.to} aria-label={`Open ${item.label}`}>
        <img src={item.src} alt="" loading="lazy" referrerPolicy="no-referrer" />
        {item.label === 'video' && <Play className="profile-media-play" aria-hidden="true" />}
      </Link>)}
    </div>}
    {empty && !loading && !error && tab === 'sparks' && <div className="profile-empty space-y-3">
      <p>{isOwn ? 'Your first post will show here. A sentence about what you’re practicing is plenty.' : 'No posts yet. Their conversations are under Replies.'}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {isOwn && !preview && <Link className={bridgePrimary} to={PUBLIC_COMPOSE}>Write a post</Link>}
        {onReplies && <button type="button" className={bridgeSecondary} onClick={onReplies}>See {isOwn ? 'my' : 'their'} replies</button>}
      </div></div>}
    {empty && !loading && !error && tab !== 'sparks' && <p className="profile-empty">No {tab} to show.</p>}
    {loading && <p className="profile-empty" role="status">Loading…</p>}
    {error && <button className="profile-empty" type="button" onClick={() => setRetry(value => value + 1)}>Couldn’t load this tab. Try again.</button>}
    {page?.next && !loading && !error && <button className="profile-empty" onClick={() => setCursor(page.next!)}>Load more</button>}
  </div>;
}
