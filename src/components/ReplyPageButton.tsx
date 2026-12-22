import type { CommunityReply, useReplies } from '@/hooks/useCommunityPost';

export function ReplyPageButton({ thread, parent, onExpand }: {
  thread: ReturnType<typeof useReplies>; parent?: CommunityReply; onExpand?: () => void;
}) {
  const id = parent?.id ?? 0;
  const failed = thread.failed === id;
  if (!thread.hasMore?.(parent) && !failed) return null;
  const label = parent ? 'Load replies to ' + (parent.authorName || parent.authorUsername || 'this comment') : 'Load more replies';
  return <button type="button" className="min-h-11 px-2 text-sm text-primary underline" disabled={thread.busy != null}
    onClick={() => { onExpand?.(); thread.loadMore(id); }}>
    {thread.busy === id ? 'Loading replies…' : failed ? 'Retry · ' + label : label}
  </button>;
}

export function ReplyPageFooter({ thread }: { thread: ReturnType<typeof useReplies> }) {
  return <>
    {thread.groups.get(0)?.filter(reply => reply.parentId).map(reply =>
      <button key={reply.id} type="button" className="min-h-11 px-2 text-sm text-primary underline"
        disabled={thread.busy != null} onClick={() => thread.showReply(reply.parentId!)}>
        Load earlier context for {reply.authorName || reply.authorUsername || 'this reply'}
      </button>)}
    <ReplyPageButton thread={thread}/>
    {thread.failed === -1 && <p role="alert">Couldn’t load this reply. <button className="min-h-11 underline" onClick={() => thread.loadMore(-1)}>Retry</button></p>}
    {thread.busy != null && <p className="sr-only" role="status">Loading more replies…</p>}
  </>;
}
