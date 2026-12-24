import { joinPath } from '@/lib/join-path';
import { ReplyPageButton, ReplyPageFooter } from './ReplyPageButton';
import { SparkMediaGallery } from '@/components/SparkMediaGallery';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from './ui/sheet';
import { CommunityPostBody } from './CommunityPostBody';
import { ReplyComposer, type ReplyTarget } from './CommunityReplyComposer';
import { SparkCommentActions } from './SparkCommentActions';
import { SparkThreadAuthor } from './SparkThreadAuthor';
import { ReplyGif } from './ReplyGif';
import { useReplies, type CommunityReply } from '@/hooks/useCommunityPost';
import type { CommunityPost, FeedReply } from '@/hooks/useCommunity';

export default function FeedReplies({post, viewer, target, setTarget, close, focusInput, onPosted, initialReaction}: {
  initialReaction?: string;
  post: CommunityPost; viewer?: string; target: ReplyTarget | null;
  setTarget: (target: ReplyTarget | null) => void; close: (restoreFocus?: boolean) => void; focusInput: boolean;
  onPosted: (reply: FeedReply) => void;
}) {
  const originalTarget = useRef(target?.id);
  const thread = useReplies(post.id, 'chrono', viewer, originalTarget.current);
  const {replies, groups, loading, error, reload, setReplies} = thread;
  const [reaction, setReaction] = useState(initialReaction);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const openedTarget = useRef(false);
  useEffect(() => {
    if (!originalTarget.current || openedTarget.current || loading) return;
    const chain = new Map(replies.map(row => [row.id, row.parentId]));
    let ancestor = chain.get(originalTarget.current);
    const parents = new Set<number>();
    while (ancestor && !parents.has(ancestor)) {
      parents.add(ancestor);
      ancestor = chain.get(ancestor);
    }
    openedTarget.current = true;
    if (parents.size) setExpanded(parents);
  }, [loading, replies]);
  const field = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const touch = useRef<number | null>(null);
  const quoting = useRef(false);
  const closed = !!post.isLocked || post.replyPolicy === 'closed';
  const locked = closed || post.canReply === false;
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      panel.current?.style.setProperty('--reply-height', viewport.height + 'px');
      panel.current?.style.setProperty('--reply-inset', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => { viewport.removeEventListener('resize', resize); viewport.removeEventListener('scroll', resize); };
  }, []);
  function row(item: CommunityReply, nested = false) {
    const children = groups.get(item.id) ?? [];
    return <li key={item.id} className="panel-reply" data-nested={nested}>
      <SparkThreadAuthor author={item}/>
      <div className="panel-reply-body"><CommunityPostBody html={item.body} autoLink/>
        <SparkMediaGallery media={item.sparkMedia} reply />
        {item.gifUrl && <ReplyGif url={item.gifUrl}/>}
      </div>
      <SparkCommentActions compact reply={item} locked={locked} audience={post.audience ?? null}
        allowReshares={post.allowReshares} canInteract={!!viewer}
        onQuote={() => { quoting.current = true; close(false); }}
        onReply={() => { setReaction(undefined); setTarget(item); field.current?.focus({preventScroll:true}); }}
        onUpdate={update => setReplies(rows => rows.map(r => r.id === item.id ? {...r, ...update} : r))}/>
      {children.length > 0 && <><button className="panel-children" aria-expanded={expanded.has(item.id)} onClick={() => setExpanded(old => {
        const next = new Set(old);
        if (next.has(item.id)) next.delete(item.id); else next.add(item.id);
        return next;
      })}>{expanded.has(item.id) ? 'Hide replies' : `View ${children.length} more ${children.length === 1 ? 'reply' : 'replies'}`}</button>
      {expanded.has(item.id) && <ul>{children.map(child => row(child, true))}</ul>}</>}
      <ReplyPageButton parent={item} thread={thread}
        onExpand={() => setExpanded(old => new Set([...old, item.id]))} />
    </li>;
  }
  return <Sheet open onOpenChange={open => { if (!open) close(); }}>
    <SheetContent ref={panel} side="bottom" className="feed-replies-sheet"
      onCloseAutoFocus={event => { if (quoting.current) event.preventDefault(); }}
      onOpenAutoFocus={event => { event.preventDefault(); (focusInput ? field.current : title.current)?.focus({preventScroll:true}); }}>
      <header onTouchStart={e => {touch.current = e.touches[0].clientY;}} onTouchEnd={e => {
        if (touch.current != null && e.changedTouches[0].clientY - touch.current > 60) close();
        touch.current = null;
      }}><span className="reply-grip"/><SheetTitle ref={title} tabIndex={-1}>Replies</SheetTitle>
        <SheetDescription className="sr-only">Replies to {post.authorName || 'this member'}’s post</SheetDescription></header>
      <div className="panel-reply-list">{loading ? <p role="status">Loading replies…</p> : error
        ? <button onClick={reload}>Couldn’t load replies. Retry</button>
        : replies.length ? <ul>{groups.get(0)?.map(item => row(item))}</ul> : <p>No replies yet.</p>}
        {!loading && !error && <ReplyPageFooter thread={thread}/>}</div>
      <footer>{closed || (viewer && locked) ? <p>Replies are closed for this post.</p>
        : !viewer ? <Link to={joinPath('/community/post/' + post.id)}>Join free to reply</Link>
        : <ReplyComposer initialReaction={reaction} postId={post.id} replyTo={target} onClear={() => setTarget(null)}
            fieldRef={field} canFollowUp={false} isLocked={locked} sparkAuthor={post.authorUsername ? '@' + post.authorUsername : post.authorName || 'Member'}
            onSubmitted={(_id, created) => {
              setReaction(undefined);
              if (created) {
                onPosted(created);
                if (created.parentId) setExpanded(old => new Set([...old, created.parentId!]));
              }
              thread.showReply(_id);
            }}/>}</footer>
    </SheetContent>
  </Sheet>;
}
