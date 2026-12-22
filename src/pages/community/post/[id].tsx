import { feel } from '@/lib/sensory';
import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import { EditConversation } from '@/components/ConversationSettings';
import { replyPolicyLabel } from '@/lib/conversation-settings';
import { commentGifUrl, sparkReplyPath } from '@/lib/spark-comments';
import { ReplyComposer, CommentHandle, handleName, type ReplyTarget } from '@/components/CommunityReplyComposer';
import { hasNativeShare, publicShareUrl, shareContent } from '@/lib/share-studio';
import { uploadedMediaUrl } from '@/lib/native-api';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SparkReadingAttachment } from '@/components/SparkReadingAttachment';
import { topicPath } from '@/lib/spark-topics';
import { SparkThreadAuthor } from '@/components/SparkThreadAuthor';
import { DeletePostDialog } from '@/components/DeletePostDialog';
import { SparkActions } from '@/components/SparkActions';
import { CommentLinkPreview } from '@/components/CommentLinkPreview';
import { ReplyGif } from '@/components/ReplyGif';
import { OriginalSparkCard, SparkMediaGallery } from '@/components/SparkMediaGallery';
import { parseFragment } from 'parse5';
import { SparkCommentActions } from '@/components/SparkCommentActions';
import { SPARK_COMMENT_LIMIT } from '@/lib/spark-comments';
import { SPARK_LIMIT, countSparkCharacters } from '@/lib/sparks';
import SparkHeartButton from '@/components/SparkHeartButton';
import { useState, useRef, useEffect } from 'react';
import { Link, Navigate, useParams, useNavigate, useLocation, useLoaderData } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft, ArrowLeft, ThumbsUp, Bookmark, Flag, MessageSquare,
  HelpCircle, Pin, Lock, CheckCircle2, MoreHorizontal,
  Eye, Tag, Share2, Sparkles, MapPin, Pencil, Trash2, Scale,
} from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { CommunityPostBody } from '@/components/CommunityPostBody';
import { PeerSafety } from '@/components/PeerSafety';
import { ReplyPageButton, ReplyPageFooter } from '@/components/ReplyPageButton';
import { ReportModal } from '@/components/ReportModal';
import AppealModal from '@/components/AppealModal';
import { usePostDetail, useReplies, type CommunityReply } from '@/hooks/useCommunityPost';
import { community_post } from 'virtual:content';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { formatDistanceToNow } from 'date-fns';

// ── Helpers ───────────────────────────────────────────────────────────────────

function Avatar({ name, image, size = 8 }: { name: string | null; image: string | null; size?: number }) {
  const s = size === 7 ? 'size-7' : 'size-8';
  if (image) return <img src={uploadedMediaUrl(image)} alt={name ?? ''} className={`${s} rounded-full object-cover shrink-0`} />;
  return (
    <div className={`${s} rounded-full bg-muted flex items-center justify-center text-xs font-semibold text-muted-foreground shrink-0`}>
      {(name ?? '?')[0].toUpperCase()}
    </div>
  );
}

// ── Poll ──────────────────────────────────────────────────────────────────────

function PollBlock({
  poll,
  postId,
  onVoted,
}: {
  poll: NonNullable<ReturnType<typeof usePostDetail>['post']>['poll'];
  postId: number;
  onVoted: () => void;
}) {
  const [voting, setVoting] = useState(false);
  const [failed, setFailed] = useState(false);
  const { session } = useSession();
  if (!poll) return null;

  const isClosed = poll.closeAt ? new Date(poll.closeAt) < new Date() : false;
  const hasVoted = poll.myVote !== null;
  const showResults = hasVoted || isClosed;

  const vote = async (choiceIndex: number) => {
    if (voting || hasVoted || isClosed) return;
    setVoting(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/community/posts/${postId}/poll/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choiceIndex }),
      });
      if (!response.ok && response.status !== 409) throw Error();
      onVoted();
    } catch { setFailed(true); }
    finally { setVoting(false); }
  };

  return (
    <div className="rounded-xl border border-border bg-[hsl(var(--card-deep))] p-4 mt-4">
      <p className="text-sm font-semibold text-foreground mb-3">{poll.question}</p>
      {failed && <p role="alert">Couldn’t save your vote. Try again.</p>}
      {!session && !isClosed && <Link className="text-primary underline" to={'/login?redirect=' + encodeURIComponent('/community/post/' + postId)}>Sign in to vote</Link>}
      <div className="space-y-2">
        {poll.choices.map((choice, i) => {
          // eslint-disable-next-line security/detect-object-injection
          const tally = poll.tallies[i] ?? 0;
          const pct = poll.totalVotes > 0 ? Math.round((tally / poll.totalVotes) * 100) : 0;
          const isMyVote = poll.myVote === i;
          return (
            <button
              key={i}
              onClick={() => vote(i)}
              disabled={!session || showResults || voting}
              className={`relative w-full text-left rounded-lg border px-3 py-2.5 text-sm transition-colors overflow-hidden ${
                isMyVote
                  ? 'border-primary text-primary'
                  : showResults
                  ? 'border-border text-foreground/70 cursor-default'
                  : 'border-border hover:border-primary/50 text-foreground'
              }`}
            >
              {showResults && (
                <span
                  className="absolute inset-y-0 left-0 bg-primary/10 transition-all"
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="relative flex items-center justify-between gap-2">
                <span>{choice}</span>
                {showResults && (
                  <span className="text-xs text-muted-foreground shrink-0">{pct}% · {tally}</span>
                )}
                {isMyVote && <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground mt-2">
        {poll.totalVotes} vote{poll.totalVotes !== 1 ? 's' : ''}
        {isClosed ? ' · Closed' : poll.closeAt ? ` · Closes ${formatDistanceToNow(new Date(poll.closeAt), { addSuffix: true })}` : ''}
      </p>
    </div>
  );
}

// ── Reply card ────────────────────────────────────────────────────────────────

function ReplyCard({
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
  sparkContext?: { original: string; parent: string; audience: string | null; allowReshares?:boolean; locked: boolean; canInteract: boolean };
  onUpdate: (reply: CommunityReply) => void;
  onAccept: (replyId: number) => void;
  onReplyTo: (reply: ReplyTarget) => void;
  onDeleted: (replyId: number) => void;
  currentUserId: string | undefined;
  depth?: number;
  children?: React.ReactNode;
}) {
  const [showActions, setShowActions] = useState(false);
  const options = useRef<HTMLButtonElement>(null);
  const [failure, setFailure] = useState('');
  const [liking, setLiking] = useState(false);
  const login = '/login?redirect=' + encodeURIComponent('/community/post/' + reply.postId + '#reply-' + reply.id);
  const [reportOpen, setReportOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editBody, setEditBody] = useState(reply.body);
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const isMyReply = currentUserId === reply.userId;

  const saveEdit = async () => {
    if ((!editBody.trim() && !reply.gifUrl && !reply.sparkMedia?.length) || editSaving || (sparkContext && countSparkCharacters(editBody) > SPARK_COMMENT_LIMIT)) return;
    setEditSaving(true);
    setFailure('');
    try {
      const response = await fetch(`/api/community/replies/${reply.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: sparkContext ? editBody : editBody.trim() }),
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

  async function likeReply() {
    if (liking) return;
    setLiking(true);
    setFailure('');
    try {
      const response = await fetch(`/api/community/replies/${reply.id}/like`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ liked: !reply.liked }),
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (typeof result.liked !== 'boolean' || !Number.isSafeInteger(result.likeCount)) throw Error();
      if (result.liked) feel('like');
      onUpdate({ ...reply, liked: result.liked, likeCount: result.likeCount });
    } catch { setFailure('Couldn’t update your like. Try again.'); }
    finally { setLiking(false); }
  }
  const ago = formatDistanceToNow(new Date(reply.createdAt), { addSuffix: true });
  const indentClass = sparkContext ? "spark-comment-node" : depth > 0 ? 'ml-6 md:ml-10 border-l-2 border-border pl-4' : '';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' as const }}
      id={`reply-${reply.id}`}
      tabIndex={-1}
      className={`${indentClass} scroll-mt-24 focus:outline focus:outline-2 focus:outline-primary`}
    >
      <div className={sparkContext ? "spark-comment-row" : `rounded-xl border p-4 ${isAccepted ? 'border-[hsl(var(--success))] bg-[hsl(var(--success))]/5' : 'border-border bg-card'}`}>
        {/* Accepted badge */}
        {isAccepted && (
          <div className="flex items-center gap-1.5 text-[hsl(var(--success))] text-xs font-semibold mb-2">
            <CheckCircle2 className="w-3.5 h-3.5" /> {community_post.acceptedAnswerLabel}
          </div>
        )}

        {/* Author row */}
        <div className={sparkContext ? "spark-thread-heading" : "flex items-start justify-between gap-2 mb-3"}>
          {sparkContext ? <SparkThreadAuthor author={reply} /> : <div className="flex items-center gap-2">
            <Avatar name={reply.authorName} image={reply.authorImage} size={7} />
            <div>
              <Link
                to={'/u/' + encodeURIComponent(reply.authorUsername || '~' + reply.userId)}
                className="text-xs font-semibold text-foreground hover:text-primary transition-colors"
              >
                {reply.authorName ?? 'Unknown'}<OfficialAccountBadge official={reply.authorOfficial} />
              </Link>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs text-muted-foreground">{ago}</p>
                {reply.authorLocation && (
                  <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground">
                    <MapPin className="w-2 h-2" />{reply.authorLocation}
                  </span>
                )}
              </div>
            </div>
          </div>}

          {/* Actions menu */}
          <div className="relative" onKeyDown={event => {
            if (event.key === 'Escape' && showActions) { event.stopPropagation(); setShowActions(false); options.current?.focus(); }
          }}>
            <button ref={options}
              onClick={() => setShowActions((v) => !v)}
              aria-label="Comment options"
              aria-expanded={showActions}
              className="grid size-11 place-items-center rounded text-muted-foreground hover:text-foreground transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            <AnimatePresence>
              {showActions && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute right-0 top-7 z-10 w-36 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
                >
                  <button
                    disabled={sparkContext?.locked}
                    onClick={() => { onReplyTo(reply); setShowActions(false); }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors"
                  >
                    Reply
                  </button>
                  {isMyReply && (
                    <button
                      onClick={() => { setEditMode(true); setEditBody(sparkContext ? parseFragment(reply.body).childNodes.map(node => "value" in node ? node.value : "").join("") || reply.body : reply.body); setShowActions(false); }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors flex items-center gap-1.5"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                  )}
                  {isMyReply && (
                    <button
                      onClick={() => { setConfirmDelete(true); setShowActions(false); }}
                      className="w-full text-left px-3 py-2 text-xs text-destructive hover:bg-muted transition-colors flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  )}
                  {!isMyReply && (currentUserId ? <>
                    <button type="button" onClick={() => { setShowActions(false); setReportOpen(true); }}
                      className="w-full min-h-11 text-left px-3 text-sm hover:bg-muted">Report reply</button>
                    <PeerSafety userId={reply.userId} />
                  </> : <Link to={login} className="inline-flex min-h-11 px-3 text-sm">Sign in to report</Link>)}
                  {isPostAuthor && postType === 'question' && !isAccepted && (
                    <button
                      onClick={() => { onAccept(reply.id); setShowActions(false); }}
                      className="w-full text-left px-3 py-2 text-xs text-[hsl(var(--success))] hover:bg-muted transition-colors"
                    >
                      {community_post.acceptAnswerLabel}
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Block sheet */}
        {sparkContext && depth > 0 && <p className="spark-comment-context">Replying to <CommentHandle name={sparkContext.parent} /> · Post by <CommentHandle name={sparkContext.original} /></p>}
        {failure && <p role="alert" className="py-1 text-sm text-foreground">{failure}</p>}
        {/* Report modal */}
        <ReportModal
          open={reportOpen}
          returnFocus={options} onClose={() => setReportOpen(false)}
          targetType="reply"
          targetId={reply.id}
        />

        {/* Confirm delete dialog */}
        <AnimatePresence>
          {confirmDelete && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 flex items-center justify-between gap-3"
            >
              <p className="text-xs text-destructive">Delete this reply?</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmDelete(false)}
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
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              rows={4}
              className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setEditMode(false)}
                className="text-xs px-3 py-1.5 rounded border border-border text-muted-foreground hover:text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                disabled={editSaving || (!editBody.trim() && !reply.gifUrl && !reply.sparkMedia?.length) || Boolean(sparkContext && countSparkCharacters(editBody) > SPARK_COMMENT_LIMIT)}
                className="text-xs px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {editSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <CommunityPostBody html={reply.body} autoLink={!!sparkContext} />
            <SparkMediaGallery media={reply.sparkMedia} reply />
            {reply.gifUrl && <ReplyGif url={reply.gifUrl} className="spark-thread-gif" />}
            {sparkContext && !reply.suppressLinkPreview && <CommentLinkPreview text={parseFragment(reply.body).childNodes.map(node => "value" in node ? node.value : "").join("") || reply.body} />}
          </>
        )}

        {/* Footer */}
        {sparkContext ? <SparkCommentActions reply={reply} onReply={() => onReplyTo(reply)} locked={sparkContext.locked} canInteract={sparkContext.canInteract} audience={sparkContext.audience} allowReshares={sparkContext.allowReshares} onUpdate={changes => onUpdate({...reply, ...changes})} /> : <div className="flex items-center gap-3 mt-3 pt-2 border-t border-border/50">
          {currentUserId ? <button type="button"
            disabled={liking || editSaving || deleting} aria-pressed={reply.liked}
            aria-label={`${reply.liked ? 'Unlike' : 'Like'} reply by ${reply.authorName || reply.authorUsername || 'member'}, ${reply.likeCount ?? 0} likes`}
            onClick={likeReply}
            className={`flex min-h-11 min-w-11 items-center gap-1 text-xs transition-colors ${reply.liked ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <ThumbsUp aria-hidden="true" className="w-3.5 h-3.5" /> {reply.likeCount}
          </button> : <Link to={login} className="inline-flex min-h-11 items-center">Sign in to like</Link>}
          <button aria-label={'Reply to ' + (reply.authorName || reply.authorUsername || 'member')}
            onClick={() => onReplyTo(reply)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" /> Reply
          </button>
        </div>}
        {!sparkContext && !!reply.likedBy?.length && <p className="text-xs text-muted-foreground">
          Liked by {reply.likedBy.join(', ')}{reply.likeCount > reply.likedBy.length ? ` and ${reply.likeCount - reply.likedBy.length} others` : ''}
        </p>}
      </div>

      {/* Nested children */}
      {children && <div className={sparkContext ? `spark-comment-branch ${depth >= 2 ? "spark-comment-branch-compact" : ""}` : "mt-2 space-y-2"}>{children}</div>}
    </motion.div>
  );
}

// ── Reply composer ────────────────────────────────────────────────────────────

// ── Main page ─────────────────────────────────────────────────────────────────

export default function PostThreadPage() {
  const loader = useLoaderData() as {canonical:string; preview:{title:string;description:string}|null} | undefined;
  const { id } = useParams<{ id: string }>();
  const { session, isPending } = useSession();
  const navigate = useNavigate();
  const postId = id ? parseInt(id) : null;

  const { post, loading: postLoading, error, reload: reloadPost, setPost } = usePostDetail(postId, session?.user.id);
  const [sort, setSort] = useState<'chrono' | 'liked'>('chrono');
  const location = useLocation();
  const { hash, pathname } = location;
  const fromCircles = typeof location.state?.fromCircles === 'string' && /^\/circles(?:\?q=[^#&]*)?$/.test(location.state.fromCircles) ? location.state.fromCircles : null;
  const anchor = /^#reply-([1-9]\d*)$/.exec(hash);
  const thread = useReplies(postId, sort, session?.user.id, anchor && Number.isSafeInteger(+anchor[1]) ? +anchor[1] : undefined);
  const { replies, loading: repliesLoading, error: repliesError, reload: reloadReplies, setReplies } = thread;
  const fromActivity = location.state?.fromActivity === true;
  const [editingSettings,setEditingSettings] = useState(false);
  const [pinStatus,setPinStatus] = useState('');
  const [missingReply, setMissingReply] = useState(false);
  const postedReply = useRef<number | null>(null);
  const focusedDestination = useRef<string | null>(null);
  useEffect(() => {
    const replyTarget = /^#reply-[1-9]\d*$/.test(hash) ? hash.slice(1) : null;
    if (isPending || postLoading || !post || (replyTarget && (repliesLoading || repliesError))) return;
    const destination = `${location.key}:${post.id}:${session?.user.id ?? ''}:${hash}`;
    if (postedReply.current !== null) {
      if (repliesLoading || repliesError) return;
      const created = document.getElementById('reply-' + postedReply.current);
      if (created) {
        postedReply.current = null;
        focusedDestination.current = destination;
        setMissingReply(false);
        created.focus({ preventScroll: true });
        created.scrollIntoView({ block: 'nearest' });
        return;
      }
    }
    const targetId = replyTarget ?? (fromActivity ? `post-${post.id}` : null);
    const target = targetId ? document.getElementById(targetId) : null;
    setMissingReply(Boolean(replyTarget && !target));
    if (!target || focusedDestination.current === destination) return;
    // Wait until the thread layout has settled. Reloading replies after a like
    // must not pull the reader back to the notification they already opened.
    const frame = requestAnimationFrame(() => {
      if (!target.isConnected) return;
      focusedDestination.current = destination;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: replyTarget ? 'center' : 'start' });
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof target.animate === 'function') {
        target.animate([{ outline: '2px solid #c9a74a' }, { outline: '2px solid transparent' }], { duration: 1600 });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, location.key, fromActivity, post, isPending, session?.user.id, postLoading, repliesLoading, repliesError, replies]);
  const returnToActivity = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/community/notifications', { replace: true });
  };
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef<HTMLElement>(null);
  function focusReply(target: ReplyTarget | null) {
    if (!postId) return;
    if (!session) { navigate('/login?redirect=' + encodeURIComponent(target ? sparkReplyPath(postId, target.id) : '/community/post/' + postId)); return; }
    setEditorOpen(true);
    setReplyTo(target);
    fieldRef.current?.focus({ preventScroll: post?.type === 'spark' });
  }
  useEffect(() => {
    const draft = window.history.state?.replyDraft;
    setReplyTo(draft?.postId === postId && draft.viewer === session?.user.id ? draft.replyTo : null);
    setEditorOpen(draft?.postId === postId && draft.viewer === session?.user.id);
    postedReply.current = null;
  }, [postId, session?.user.id]);
  useEffect(() => {
    if (editorOpen) fieldRef.current?.focus({preventScroll:true});
  }, [editorOpen, replyTo]);
  const [showShareToast, setShowShareToast] = useState(false);

  const [muting, setMuting] = useState(false);
  const [muteStatus, setMuteStatus] = useState('');
  const [appealOpen, setAppealOpen] = useState(false);
  const [postReportOpen, setPostReportOpen] = useState(false);
  const postOptions = useRef<HTMLButtonElement>(null);
  const [postEditMode, setPostEditMode] = useState(false);
  const [postEditTitle, setPostEditTitle] = useState('');
  const [postEditBody, setPostEditBody] = useState('');
  const [postEditSaving, setPostEditSaving] = useState(false);
  const [postEditError, setPostEditError] = useState(false);
  const [postConfirmDelete, setPostConfirmDelete] = useState(false);

  const signInPath = '/login?redirect=' + encodeURIComponent(pathname + hash);

  // ── Actions ──────────────────────────────────────────────────────────────

  const [bookmarkPending,setBookmarkPending] = useState(false);
  const [bookmarkError,setBookmarkError] = useState(false);
  const toggleBookmark = async () => {
    if (!post || bookmarkPending) return;
    if (!session) { navigate(signInPath); return; }
    setBookmarkPending(true); setBookmarkError(false);
    try {
      const response = await fetch(`/api/community/posts/${post.id}/bookmark`, { method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({bookmarked:!post.bookmarked}) });
      if (!response.ok) throw Error();
      const {bookmarked} = await response.json();
      if (bookmarked === true && !post.bookmarked) feel('save');
      setPost(current => current?.id === post.id ? {...current,bookmarked} : current);
    } catch { setBookmarkError(true); } finally { setBookmarkPending(false); }
  };

  const savePostEdit = async () => {
    if (!post || postEditSaving || (post.type === 'spark' && countSparkCharacters(postEditTitle) > SPARK_LIMIT)) return;
    setPostEditSaving(true);
    setPostEditError(false);
    const title = postEditTitle;
    try {
      const response = await fetch(`/api/community/posts/${post.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(post.type === 'spark' ? { title } : { title, body: postEditBody }),
      });
      if (!response.ok) throw new Error('Post edit failed');
      setPostEditMode(false);
      setPost((current) => current?.id === post.id ? { ...current, title, body: postEditBody } : current);
    } catch {
      setPostEditError(true);
    } finally {
      setPostEditSaving(false);
    }
  };

  const toggleConversationMute = async () => {
    if (!post || muting) return;
    setMuting(true);
    try {
      const response = await fetch('/api/community/mute', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: post.id, muted: !post.muted }),
      });
      if (!response.ok) throw Error();
      const { muted } = await response.json() as { muted: boolean };
      setPost(current => current?.id === post.id ? { ...current, muted } : current);
      setMuteStatus(muted ? 'Conversation muted.' : 'Conversation unmuted.');
    } catch { setMuteStatus('Couldn’t change conversation notifications.'); }
    finally { setMuting(false); }
  };

  const [accepting, setAccepting] = useState(false);
  const [answerError, setAnswerError] = useState(false);
  const focusAfterModeration = useRef(false);
  useEffect(() => {
    function invalidate() {
      focusAfterModeration.current = true;
      setReplyTo(null);
      setEditorOpen(false);
    }
    window.addEventListener('spellful:peer-safety', invalidate);
    return () => window.removeEventListener('spellful:peer-safety', invalidate);
  }, []);
  useEffect(() => {
    if (!focusAfterModeration.current || postLoading || repliesLoading) return;
    focusAfterModeration.current = false;
    (document.querySelector<HTMLElement>('.spark-comment-thread [id^="reply-"]') ??
      document.getElementById('post-' + postId) ?? threadRef.current?.querySelector<HTMLElement>('button,a'))?.focus();
  }, [postLoading, repliesLoading, postId]);
  const handleReplyDeleted = () => {
    reloadReplies();
    reloadPost();
  };

  const acceptAnswer = async (replyId: number) => {
    if (!post || accepting) return;
    setAnswerError(false);
    setAccepting(true);
    try {
      const response = await fetch(`/api/community/posts/${post.id}/accept-answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyId }),
      });
      if (!response.ok || !(await response.json()).ok) throw Error();
      setPost(current => current?.id === post.id ? { ...current, acceptedReplyId: replyId } : current);
    } catch { setAnswerError(true); }
    finally { setAccepting(false); }
  };

  const sharePost = async () => {
    const url = publicShareUrl(post?.type === 'spark' ? new URL(pathname, window.location.href).href : window.location.href);
    if (hasNativeShare()) {
      const result = await shareContent({ title: post?.title, url });
      if (result.method === 'clipboard') setShowShareToast(true);
    } else {
      try {
        await navigator.clipboard.writeText(url);
        setShowShareToast(true);
      } catch {
        return;
      }
    }
    setTimeout(() => setShowShareToast(false), 2000);
    // Track share count (fire-and-forget — non-critical)
    if (post?.id) {
      void fetch(`/api/community/posts/${post.id}/share`, {
        method: 'POST',
        credentials: 'include',
      });
    }
  };

  // ── Build threaded reply tree ─────────────────────────────────────────────

  const spark = post?.type === 'spark';
  useEffect(() => {
    const viewport = window.visualViewport;
    const main = threadRef.current;
    if (!viewport || !main) return;
    const fit = () => {
      main.style.setProperty('--thread-height', viewport.height + 'px');
      main.style.setProperty('--thread-top', viewport.offsetTop + 'px');
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
      main.style.removeProperty('--thread-height');
      main.style.removeProperty('--thread-top');
    };
  }, [spark]);
  const sparkAuthor = post ? handleName(post) : undefined;
  const visibleReplies = new Map(replies.map(reply => [reply.id, reply]));
  const updateReply = (reply: CommunityReply) => setReplies(items => items.map(item => item.id === reply.id ? reply : item));
  const buildTree = (parentId = 0, depth = 0): React.ReactNode[] => {
    return (thread.groups.get(parentId) ?? [])
      .map((r) => (
        <ReplyCard
          key={r.id}
          reply={r}
          isAccepted={post?.acceptedReplyId === r.id}
          isPostAuthor={session?.user?.id === post?.userId}
          postType={post?.type ?? 'discussion'}
          postId={post?.id ?? 0}
          sparkContext={sparkAuthor && post ? {
            original: sparkAuthor,
            parent: parentId !== null && visibleReplies.has(parentId) ? handleName(visibleReplies.get(parentId)!) : sparkAuthor,
            audience: post.audience, allowReshares:post.allowReshares,
            locked: post.canReply === false || post.isLocked || !session,
            canInteract: !!session,
          } : undefined}
          onUpdate={updateReply}
          onAccept={acceptAnswer}
          onReplyTo={focusReply}
          onDeleted={handleReplyDeleted}
          currentUserId={session?.user?.id}
          depth={depth}
        >
          {spark && editorOpen && replyTo?.id === r.id && composer}
          {thread.groups.has(r.id) ? buildTree(r.id, depth + 1) : null}
          {thread.hasMore(r) && <ReplyPageButton thread={thread} parent={r}/>}
        </ReplyCard>
      ));
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const tags = post?.tags ? post.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];
  const pageTitle = loader?.preview?.title ?? 'Spellful';
  const description = loader?.preview?.description ?? 'Open in Spellful.';
  const canonical = loader?.canonical;
  const image = canonical ? new URL('/api/community/posts/'+postId+'/link-image',canonical).href : '/airo-assets/images/pages/og-image';

  const composer = <>
    {post?.replyPolicy && post.replyPolicy !== 'everyone' && <p className="text-sm text-muted-foreground">{replyPolicyLabel(post.replyPolicy)}</p>}
    {post && !session && !isPending && post.replyPolicy !== 'closed' && <Link className="text-sm text-primary" to={signInPath}>Sign in to reply</Link>}
    {post && session && (
      <ReplyComposer
        key={post.id}
        fieldRef={fieldRef}
        sparkAuthor={spark ? sparkAuthor : undefined}
        onClose={spark ? () => { setEditorOpen(false); setReplyTo(null); } : undefined}
        canFollowUp={!spark && session?.user?.id === post.userId}
        postId={post.id}
        replyTo={replyTo}
        onClear={() => setReplyTo(null)}
        onSubmitted={replyId => {
          setEditorOpen(false);
          postedReply.current = replyId ?? null;
          thread.showReply(replyId);
          setPost(current => current?.id === post.id ? { ...current, replyCount: current.replyCount + 1 } : current);
        }}
        isLocked={post.isLocked || post.canReply === false}
      />
    )}
  </>;

  if (post?.originalSpark && (post.reshareOf || post.replyReshare)) {
    const source = post.originalSpark;
    return <Navigate replace state={location.state} to={source.replyId ? sparkReplyPath(source.id, source.replyId) : '/community/post/' + source.id}/>;
  }
  return (
    <>
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={pageTitle}/><meta property="og:description" content={description}/>
        <meta property="og:site_name" content="Spellful"/><meta property="og:type" content="article"/>
        <meta property="og:image" content={image}/><meta property="og:image:secure_url" content={image}/>
        <meta property="og:image:alt" content="Spellful"/><meta name="twitter:image" content={image}/>
        <meta name="twitter:title" content={pageTitle}/><meta name="twitter:description" content={description}/>
        {canonical && <link rel="canonical" href={canonical}/>}
        {canonical && <meta property="og:url" content={canonical}/>}
        <meta name="robots" content="noindex" />
      </Helmet>

      <main ref={threadRef} className="spark-comments">
        {/* Top bar */}
        {spark ? <div className="spark-comments-header">
          <button type="button" aria-label={fromActivity ? 'Back to Activity' : fromCircles ? 'Back to Circles' : 'Back to feed'} onClick={() => {
            if (fromActivity) returnToActivity();
            else if (fromCircles) navigate(fromCircles);
            else if (window.history.state?.idx > 0) navigate(-1);
            else navigate(post?.forumPost && post.categorySlug ? '/community/' + post.categorySlug : '/');
          }}><ChevronLeft aria-hidden="true" /></button>
          <h1>Comments</h1>
        </div> : <div className="border-b border-border bg-[hsl(var(--card-deep))]">
          <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
            {fromActivity ? <button type="button" onClick={returnToActivity}
              className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Activity
            </button> : <Link
              to={fromCircles ?? (post?.categorySlug ? `/community/${post.categorySlug}` : '/community')}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {fromCircles ? 'Back to Circles' : post?.categoryName ?? community_post.backLabel}
            </Link>}
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors"
              style={{ fontFamily: 'var(--font-sans)' }}
            >
              ✦ Spellful Home
            </Link>
          </div>
        </div>}

        <div className="spark-thread-scroll">
          {/* ── Post ── */}
          {postLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center">
              <p role="status" className="text-sm text-muted-foreground">{error === 'Not found' ? community_post.notFoundText : error}</p>
              {error !== 'Not found' && <Button variant="outline" size="sm" className="mt-4 mr-2" onClick={reloadPost}>Try again</Button>}
              {fromActivity
                ? <Button variant="outline" size="sm" className="mt-4" onClick={returnToActivity}>Return to Activity</Button>
                : <Link to="/community"><Button variant="outline" size="sm" className="mt-4">{community_post.backToCommunityLabel}</Button></Link>}
            </div>
          ) : post ? (
            <article id={`post-${post.id}`} tabIndex={-1} className={`${spark ? "spark-original" : "relative rounded-xl border border-border bg-card p-5 md:p-6"} focus:outline focus:outline-2 focus:outline-primary`}>
              {spark && <SparkThreadAuthor author={post} edited={post.updatedAt !== post.createdAt} />}
              {/* Badges row */}
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {post.type === 'question' && (
                  <Badge variant="outline" className="gap-1 text-accent border-accent/40 text-xs">
                    <HelpCircle className="w-3 h-3" /> Question
                  </Badge>
                )}
                {post.acceptedReplyId && (
                  <Badge variant="outline" className="gap-1 text-[hsl(var(--success))] border-[hsl(var(--success))]/40 text-xs">
                    <CheckCircle2 className="w-3 h-3" /> Solved
                  </Badge>
                )}
                {post.isPinned && <Badge variant="outline" className="gap-1 text-primary border-primary/40 text-xs"><Pin className="w-3 h-3" /> Pinned</Badge>}
                {post.isLocked && <Badge variant="outline" className="gap-1 text-muted-foreground text-xs"><Lock className="w-3 h-3" /> Locked</Badge>}
                {(post.type !== 'spark' || post.forumPost) && post.categoryName && (
                  <Link to={`/community/${post.categorySlug}`}>
                    <Badge variant="secondary" className="text-xs hover:bg-secondary/80 transition-colors">{post.categoryName}</Badge>
                  </Link>
                )}
              </div>

              {/* Title */}
              {spark ? <p className="spark-original-text">{post.title}</p> : <h1 className="font-heading text-xl md:text-2xl text-foreground mb-4 whitespace-pre-wrap break-words leading-snug">{post.title}</h1>}

              {/* Author */}
              {!spark && <div className="flex items-center gap-2 mb-4">
                <Avatar name={post.authorName} image={post.authorImage} size={8} />
                <div>
                  <Link
                    to={'/u/' + encodeURIComponent(post.authorUsername || '~' + post.userId)}
                    className="text-sm font-semibold text-foreground hover:text-primary transition-colors"
                  >
                    {post.authorName ?? 'Unknown'}<OfficialAccountBadge official={post.authorOfficial} />
                  </Link>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(post.createdAt), { addSuffix: true })}
                      {post.updatedAt !== post.createdAt && ' · edited'}
                    </p>
                    {post.authorLocation && (
                      <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                        <MapPin className="w-2.5 h-2.5" />{post.authorLocation}
                      </span>
                    )}
                  </div>
                </div>
              </div>}

              {post.postLocation && <p className="flex items-center gap-1 break-words text-xs text-muted-foreground"><MapPin size={13} className="shrink-0" aria-label="Post location" />{post.postLocation}</p>}
              {/* Hero image */}
              {spark && !post.forumPost && post.sparkTopic && <Link className="inline-flex min-h-8 items-center text-xs text-primary" to={topicPath(post.sparkTopic)}>{post.sparkTopic}</Link>}
              {spark && post.sparkReading && <SparkReadingAttachment reading={post.sparkReading} postId={post.id} />}
              {spark && <SparkMediaGallery media={post.sparkMedia} />}
              {spark && post.originalSparkId && <OriginalSparkCard spark={post.originalSpark} />}
              {!post.sparkMedia?.length && post.imageUrl && (
                commentGifUrl(post.imageUrl) ? <ReplyGif url={post.imageUrl} className="post-gif" /> : <img
                  src={uploadedMediaUrl(post.imageUrl)}
                  alt=""
                  className="w-full rounded-lg object-cover max-h-72 mb-4"
                  loading="lazy"
                />
              )}

              {/* Body */}
              {post.type !== 'spark' && <CommunityPostBody html={post.body} />}

              {/* Poll */}
              {post.poll && (
                <PollBlock poll={post.poll} postId={post.id} onVoted={reloadPost} />
              )}

              {/* Tags */}
              {!spark && tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-4">
                  <Tag className="w-3.5 h-3.5 text-muted-foreground mt-0.5" />
                  {tags.map((tag) => (
                    <span key={tag} className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {session && !spark && <div className="absolute right-1 top-0 z-10">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><button className="grid size-11 place-items-center" type="button" aria-label="Conversation options"><MoreHorizontal size={18} /></button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem disabled={muting} onSelect={() => void toggleConversationMute()}>
                      {post.muted ? 'Unmute conversation alerts' : 'Mute conversation alerts'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>}
              {session && !spark && session.user.id !== post.userId && <PeerSafety userId={post.userId} />}
              {muteStatus && <p role="status" className="text-xs text-muted-foreground">{muteStatus}</p>}
              {editingSettings && post && <EditConversation post={post} onDone={()=>{ setEditingSettings(false); reloadPost(); }}/>}
              {pinStatus && <p role="status">{pinStatus}</p>}
              {/* Action bar */}
              {spark ? <SparkActions post={post} canInteract={!!session} thread={{
                locked: post.canReply === false || post.isLocked,
                onReply: () => focusReply(null),
                onShare: sharePost,
                menu: <>
                  {post.canPinWelcome && <DropdownMenuItem onSelect={async()=>{
                    try {
                      const r=await fetch('/api/admin/community/posts/'+post.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({welcomePinned:!post.welcomePinned})});
                      if (!r.ok) throw Error();
                      setPinStatus(post.welcomePinned ? 'Welcome unpinned.' : 'Welcome pinned to For You.');reloadPost();
                    } catch {setPinStatus('Couldn’t update the welcome pin.');}
                  }}>{post.welcomePinned ? 'Unpin welcome' : 'Pin as public welcome'}</DropdownMenuItem>}
                  {session?.user.id === post.userId && <DropdownMenuItem onSelect={()=>setEditingSettings(true)}>Edit conversation settings</DropdownMenuItem>}
                  {session && <DropdownMenuItem disabled={muting} onSelect={toggleConversationMute}>{post.muted ? 'Unmute conversation alerts' : 'Mute conversation alerts'}</DropdownMenuItem>}
                  {session?.user.id === post.userId ? <>
                    <DropdownMenuItem onSelect={() => { setPostEditTitle(post.title); setPostEditBody(post.body); setPostEditError(false); setPostEditMode(true); }}>Edit Post</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setPostConfirmDelete(true)}>Delete Post</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setAppealOpen(true)}>Appeal moderation decision</DropdownMenuItem>
                  </> : session ? <DropdownMenuItem onSelect={() => setPostReportOpen(true)}>Report Post</DropdownMenuItem>
                    : <DropdownMenuItem asChild><Link to={signInPath}>Sign in to report</Link></DropdownMenuItem>}
                </>,
              }} /> : <div className="flex items-center gap-2 mt-5 pt-4 border-t border-border/50 flex-wrap">
                {session ? <SparkHeartButton regularLike postId={post.id} liked={post.liked} likeCount={post.likeCount} />
                  : <Link className="inline-flex min-h-11 items-center text-sm" to={signInPath}>Sign in to like</Link>}
                {post.type !== 'spark' && !!post.likedBy?.length && <p className="text-xs">Liked by {post.likedBy.join(', ')}{post.likeCount > post.likedBy.length ? ` and ${post.likeCount - post.likedBy.length} others` : ''}</p>}

                {post.type !== 'spark' && (
                <button
                  disabled={bookmarkPending} aria-pressed={post.bookmarked}
                  onClick={toggleBookmark}
                  className={`flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border transition-colors ${
                    post.bookmarked
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:text-foreground hover:border-primary/40'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {post.bookmarked ? 'Saved to Grimoire' : 'Save to Grimoire'}
                </button>
                )}

                {bookmarkError && <span role="alert">Couldn’t update your Grimoire. Try again.</span>}
                {post.type !== 'spark' && post.audience === 'public' && !post.isHidden && (
                  <Link
                    to={'/community/new?quote=' + post.id}
                    className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> {spark ? "Quote or reshare" : "Quote post"}
                  </Link>
                )}

                <button
                  onClick={sharePost}
                  className="relative flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {community_post.shareLabel}
                  <AnimatePresence>
                    {showShareToast && (
                      <motion.span
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] bg-foreground text-background px-2 py-0.5 rounded whitespace-nowrap"
                      >
                        {community_post.copiedLabel}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>

                {session?.user?.id === post.userId ? (
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      onClick={() => { setPostEditTitle(post.title); setPostEditBody(post.body); setPostEditError(false); setPostEditMode(true); }}
                      className="flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => setPostConfirmDelete(true)}
                      className="flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-lg text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                    <button
                      onClick={() => setAppealOpen(true)}
                      className="flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-lg text-muted-foreground hover:text-primary transition-colors"
                      title="Appeal a moderation decision"
                    >
                      <Scale className="w-3.5 h-3.5" /> Appeal
                    </button>
                  </div>
                ) : (
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      ref={postOptions} onClick={() => session ? setPostReportOpen(true) : navigate(signInPath)}
                      className="flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-lg text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5" /> {community_post.reportLabel}
                    </button>
                  </div>
                )}

                {!spark && <div className="flex items-center gap-3 text-xs text-muted-foreground ml-2">
                  <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {post.viewCount}</span>
                  <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" /> {post.replyCount}</span>
                </div>}
              </div>}
              {spark && showShareToast && <p role="status" className="text-xs">{community_post.copiedLabel}</p>}
            </article>
          ) : null}

          {spark && editorOpen && !replyTo && composer}
          {postConfirmDelete && post && <DeletePostDialog postId={post.id}
            onCancel={() => setPostConfirmDelete(false)}
            onDeleted={() => navigate((!spark || post.forumPost) && post.categorySlug ? `/community/${post.categorySlug}` : '/')} />}

          {/* Post edit form */}
          <AnimatePresence>
            {postEditMode && post && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-primary/40 bg-card p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold text-foreground">{post.type === 'spark' ? 'Edit Post' : 'Edit post'}</h2>
                {post.type === 'spark' ? (
                  <div>
                    <label className="sr-only" htmlFor="edit-spark">Your Post</label>
                    <textarea id="edit-spark" rows={3} value={postEditTitle} onChange={event => setPostEditTitle(event.target.value)}
                      aria-describedby="edit-spark-count" className="w-full rounded-lg border border-border bg-muted px-3 py-2" />
                    <p id="edit-spark-count" className="text-xs text-muted-foreground">{countSparkCharacters(postEditTitle)}/{SPARK_LIMIT} characters</p>
                  </div>
                ) : (
                  <>
                <div className="space-y-2">
                  <label className="text-xs text-muted-foreground">Title</label>
                  <input
                    type="text"
                    value={postEditTitle}
                    onChange={(e) => setPostEditTitle(e.target.value)}
                    className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-muted-foreground">Body</label>
                  <textarea
                    value={postEditBody}
                    onChange={(e) => setPostEditBody(e.target.value)}
                    rows={8}
                    className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                  </>
                )}
                {postEditError && <p role="alert" className="text-sm text-destructive">Couldn’t save your changes. Try again.</p>}
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setPostEditMode(false)}
                    className="text-xs px-3 py-1.5 rounded border border-border text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={savePostEdit}
                    disabled={postEditSaving || (!postEditTitle.trim() && !post.sparkMedia?.length && !post.sparkReading && !post.originalSparkId && !commentGifUrl(post.imageUrl)) || (post.type === 'spark' && countSparkCharacters(postEditTitle) > SPARK_LIMIT)}
                    className="text-xs px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                  >
                    {postEditSaving ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Post report modal */}
          {post && (
            <ReportModal
              open={postReportOpen} returnFocus={postOptions}
              onClose={() => { setPostReportOpen(false); if (spark) document.querySelector<HTMLButtonElement>('.spark-thread-more')?.focus(); }}
              targetType="post"
              targetId={post.id}
            />
          )}

          {appealOpen && post && <AppealModal targetType="post" targetId={post.id} onClose={() => setAppealOpen(false)} />}
          {post && missingReply && <p role="status" className="py-2 text-sm text-muted-foreground">
            That reply is unavailable. You can still read the conversation.
            {fromActivity && <button type="button" onClick={returnToActivity} className="ml-2 min-h-11 text-primary underline">Return to Activity</button>}
          </p>}
          {/* ── Replies ── */}
          {post && (
            <section>
              <div className={spark ? "sr-only" : "flex items-center justify-between mb-3"}>
                <h2 className="text-sm font-semibold text-foreground">
                  {post.replyCount} {post.replyCount === 1 ? 'Reply' : 'Replies'}
                </h2>
                <div className="flex items-center gap-1">
                  {!spark && (['chrono', 'liked'] as const).map((s) => (
                    <button
                      key={s}
                      aria-pressed={sort === s} onClick={() => setSort(s)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        sort === s ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {s === 'chrono' ? community_post.sortOldest : community_post.sortTop}
                    </button>
                  ))}
                </div>
              </div>

              {answerError && <p role="alert">Couldn’t accept the answer. Try again.</p>}
              {repliesLoading ? (
                <div className="space-y-3" role="status" aria-label="Loading replies">
                  {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
                </div>
              ) : repliesError ? (
                <p role="status" className="py-2 text-sm">Couldn’t load replies. <button type="button" onClick={reloadReplies} className="text-primary underline">Try again</button></p>
              ) : replies.length === 0 ? (
                <div className="rounded-xl border border-border bg-card p-8 text-center">
                  <ReplyPageFooter thread={thread}/>
                  <Sparkles className="w-6 h-6 text-primary/40 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">{community_post.noRepliesText}</p>
                </div>
              ) : (
                <div className="spark-comment-thread">
                  {buildTree()}
                  <ReplyPageFooter thread={thread}/>
                </div>
              )}
            </section>
          )}

          {post && !spark && !post.isLocked && session?.user?.id === post.userId && (
            <Link
              to={`/tarot?followUp=${post.id}`}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-primary hover:border-primary"
            >
              <Sparkles className="h-4 w-4" /> Draw tarot for a follow-up
            </Link>
          )}



        </div>
        <div className="spark-thread-dock">{(!spark || !session || post?.canReply === false || post?.isLocked) && composer}</div>
      </main>
    </>
  );
}
