import { ReplyPageButton, ReplyPageFooter } from './ReplyPageButton';
import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import { SparkMediaGallery } from '@/components/SparkMediaGallery';
import { Link } from 'react-router';
import { CommunityPostBody } from './CommunityPostBody';
import { ReplyGif } from './ReplyGif';
import { CommentLinkPreview } from './CommentLinkPreview';
import { SparkCommentActions } from './SparkCommentActions';
import type { CommunityPost } from '@/hooks/useCommunity';
import type { useReplies, CommunityReply } from '@/hooks/useCommunityPost';

export default function InlineReplyList({thread, onReply, post, viewer, onQuote}: {
  thread: ReturnType<typeof useReplies>; onReply?: (reply: CommunityReply) => void;
  post?: Partial<Pick<CommunityPost, 'audience' | 'allowReshares' | 'isLocked' | 'canReply'>>;
  viewer?: string; onQuote?: () => void;
}) {
  const renderReplies = (id: number): React.ReactNode => thread.groups.get(id)?.map(reply => <div className="explore-reply" key={reply.id} data-nested={!!reply.parentId}>
          <Link to={'/u/'+encodeURIComponent(reply.authorUsername || '~'+reply.userId)}><strong>{reply.authorName || 'Member'}<OfficialAccountBadge official={reply.authorOfficial} /></strong></Link>
          <CommunityPostBody html={reply.body} autoLink/>
          <SparkMediaGallery media={reply.sparkMedia} reply />
          {reply.gifUrl && <ReplyGif url={reply.gifUrl}/>}
          {!reply.suppressLinkPreview && <CommentLinkPreview text={reply.body}/>}
          {post ? <SparkCommentActions reply={reply} canInteract={!!viewer} audience={post.audience ?? null}
            allowReshares={post.allowReshares} locked={!!post.isLocked || post.canReply === false || !onReply}
            onReply={() => onReply?.(reply)} onQuote={onQuote}
            onUpdate={update => thread.setReplies(rows => rows.map(row => row.id === reply.id ? { ...row, ...update } : row))}/>
            : onReply && <button onClick={() => onReply?.(reply)}>Reply</button>}
          <ReplyPageButton parent={reply} thread={thread} />
          {renderReplies(reply.id)}
        </div>);
  return <>
      <h3>Replies</h3>
      {thread.error ? <button onClick={thread.reload}>Retry loading replies</button> : thread.loading ? <p role="status">Loading replies…</p> :
        <>{renderReplies(0)}<ReplyPageFooter thread={thread}/></>}
  </>;
}
