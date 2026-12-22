import { Children, useRef, useState } from 'react';
import { CheckCircle2, Flag, MapPin, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { parseFragment } from 'parse5';
import { community_post } from 'virtual:content';
import type { CommunityReply } from '@/hooks/useCommunityPost';
import { SPARK_COMMENT_LIMIT, sparkReplyPath } from '@/lib/spark-comments';
import { countSparkCharacters } from '@/lib/sparks';
import { Link } from 'react-router';
import { PeerSafety } from './PeerSafety';
import { CommentLinkPreview } from './CommentLinkPreview';
import { CommunityPostBody } from './CommunityPostBody';
import { CommentHandle, type ReplyTarget } from './CommunityReplyComposer';
import { ReplyGif } from './ReplyGif';
import { ReportModal } from './ReportModal';
import { SparkCommentActions } from './SparkCommentActions';
import { SparkMediaGallery } from './SparkMediaGallery';
import { SparkThreadAuthor } from './SparkThreadAuthor';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/dropdown-menu';

export function ReplyCard({
  reply,
  isAccepted,
  isPostAuthor,
  postType,
  sparkContext,
  onUpdate,
  onAccept,
  onReplyTo,
  onDeleted,
  currentUserId,
  depth = 0,
  children,
}: {
  reply: CommunityReply;
  isAccepted: boolean;
  isPostAuthor: boolean;
  postType: 'discussion' | 'question' | 'spark';
  postId: number;
  sparkContext?: { original: string; parent: string; audience: string | null; allowReshares?: boolean; locked: boolean; canInteract: boolean };
  onUpdate: (reply: CommunityReply) => void;
  onAccept: (replyId: number) => void;
  onReplyTo: (reply: ReplyTarget) => void;
  onDeleted: (replyId: number) => void;
  currentUserId: string | undefined;
  depth?: number;
  children?: React.ReactNode;
}) {
  const options = useRef<HTMLButtonElement>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [failure, setFailure] = useState('');
  const login = '/login?redirect=' + encodeURIComponent(sparkReplyPath(reply.postId, reply.id));
  const [reportOpen, setReportOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editBody, setEditBody] = useState(reply.body);
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const isMyReply = !!currentUserId && currentUserId === reply.userId;
  const spark = postType === 'spark';
  const editableBody = spark
    ? parseFragment(reply.body).childNodes.map(node => 'value' in node ? node.value : '').join('') || reply.body
    : reply.body;
  const hasChildren = Children.toArray(children).length > 0;
  const invalidEdit = (!editBody.trim() && !reply.gifUrl && !reply.sparkMedia?.length)
    || (editMode && spark && countSparkCharacters(editBody) > SPARK_COMMENT_LIMIT);

  const saveEdit = async () => {
    if (invalidEdit || editSaving) return;
    setEditSaving(true);
    setFailure('');
    try {
      const response = await fetch(`/api/community/replies/${reply.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: spark ? editBody : editBody.trim() }),
      });
      if (!response.ok) throw Error();
      const { body } = await response.json();
      if (typeof body !== 'string') throw Error();
      setEditMode(false);
      onUpdate({ ...reply, body });
    } catch { setFailure('Couldn’t save this edit. Your draft is still here. Try again.'); }
    finally { setEditSaving(false); }
  };

  const deleteReply = async () => {
    if (deleting) return;
    setDeleting(true);
    setFailure('');
    try {
      const res = await fetch(`/api/community/replies/${reply.id}`, { method: 'DELETE' });
      if (!res.ok || !(await res.json()).ok) throw Error();
      onDeleted(reply.id);
    } catch { setFailure('Couldn’t delete this reply. Try again.'); }
    finally { setDeleting(false); }
  };

  // Keep every depth in one column. The line runs through the avatar gutter
  // only within a branch, so unconnected top-level replies stay separate.
  return (
    <div className={depth ? 'group/branch' : undefined}>
      <article
        id={`reply-${reply.id}`}
        tabIndex={-1}
        className="relative min-w-0 scroll-mt-24 border-b border-border/70 pb-2 pl-[3.875rem] pr-4 pt-3 [overflow-wrap:anywhere] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      >
        {depth > 0 && <span aria-hidden="true" className="absolute left-[2.0625rem] top-0 h-2.5 w-0.5 bg-border" />}
        {hasChildren ? <span aria-hidden="true" className="absolute -bottom-px left-[2.0625rem] top-[3.125rem] w-0.5 bg-border" />
          : depth > 0 && <span aria-hidden="true" className="absolute -bottom-px left-[2.0625rem] top-[3.125rem] hidden w-0.5 bg-border group-[:not(:last-child)]/branch:block" />}

        <div className="flex min-h-5 items-center justify-between gap-1">
          <SparkThreadAuthor author={reply} permalinkReply edited={reply.updatedAt !== reply.createdAt} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button ref={options} type="button" aria-label="Comment options" className="-my-3 -mr-3 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-primary">
                <MoreHorizontal size={18} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="[&>[role=menuitem]]:min-h-11" onCloseAutoFocus={event => {
              if (safetyOpen || reportOpen) event.preventDefault();
            }}>
              {isMyReply ? <>
                <DropdownMenuItem onSelect={() => { setEditMode(true); setEditBody(editableBody); }}>
                  <Pencil /> Edit
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </> : currentUserId ? <>
                <DropdownMenuItem onSelect={() => setReportOpen(true)}><Flag /> Report reply</DropdownMenuItem>
                {reply.userId && (
                  <DropdownMenuItem onSelect={() => setSafetyOpen(true)}>Safety options for this member</DropdownMenuItem>
                )}
              </> : <DropdownMenuItem asChild><Link to={login}>Sign in to report</Link></DropdownMenuItem>}
              {isPostAuthor && postType === 'question' && !isAccepted && (
                <DropdownMenuItem className="text-success" onSelect={() => onAccept(reply.id)}>
                  <CheckCircle2 /> {community_post.acceptAnswerLabel}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {depth > 0 && sparkContext && (
          <p className="text-xs text-muted-foreground">Replying to <CommentHandle name={sparkContext.parent} /></p>
        )}
        {isAccepted && (
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-success">
            <CheckCircle2 size={14} /> {community_post.acceptedAnswerLabel}
          </p>
        )}
        {!spark && reply.authorLocation && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin size={12}/>{reply.authorLocation}</p>
        )}
        {failure && <p role="alert" className="py-1 text-sm text-foreground">{failure}</p>}
        {safetyOpen && currentUserId && reply.userId && !isMyReply && (
          <PeerSafety userId={reply.userId} open={safetyOpen} onOpenChange={open => {
            setSafetyOpen(open);
            if (!open) options.current?.focus({ preventScroll: true });
          }} />
        )}
        {reportOpen && <ReportModal
          open={reportOpen} returnFocus={options}
          onClose={() => setReportOpen(false)}
          targetType="reply"
          targetId={reply.id}
        />}

        {/* Confirm delete dialog */}
        <AnimatePresence>
          {confirmDelete && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-xs text-destructive">Delete this reply?</p>
              <div className="flex gap-2">
                <button
                  onClick={() => { setConfirmDelete(false); setFailure(''); }}
                  className="text-xs px-2 py-1 rounded border border-border text-muted-foreground hover:text-foreground transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={deleteReply}
                  disabled={deleting}
                  className="text-xs px-2 py-1 rounded bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors disabled:opacity-50"
                >
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Body / edit mode */}
        {editMode ? (
          <div className="mt-3 space-y-2">
            <textarea
              aria-label="Edit reply"
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              rows={4}
              className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => { setEditMode(false); setFailure(''); }}
                className="text-xs px-3 py-1.5 rounded border border-border text-muted-foreground hover:text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                disabled={editSaving || invalidEdit}
                className="text-xs px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {editSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <CommunityPostBody html={reply.body} permalink="reply" />
            <SparkMediaGallery media={reply.sparkMedia} reply permalink />
            {reply.gifUrl && <ReplyGif url={reply.gifUrl} className="spark-thread-gif" />}
            {spark && !reply.suppressLinkPreview && <CommentLinkPreview text={editableBody} />}
          </>
        )}
        <SparkCommentActions
          permalink
          reply={reply}
          onReply={() => onReplyTo(reply)}
          mutating={editSaving || deleting}
          locked={!!sparkContext?.locked}
          canInteract={sparkContext?.canInteract ?? !!currentUserId}
          audience={sparkContext?.audience ?? null}
          allowReshares={sparkContext?.allowReshares}
          onUpdate={changes => onUpdate({ ...reply, ...changes })}
        />
      </article>
      {children}
    </div>
  );
}
