import { QuickReactions } from '@/components/QuickReactions';
import { AnswerBox } from '@/components/AnswerBox';
import { VISIBLE_COUNT } from '@/lib/quick-reactions';
import { joinPath } from '@/lib/join-path';
import { feel } from '@/lib/sensory';
import PostCard from '@/components/PostCard';
import CommunityShell from '@/components/CommunityShell';
import { ReplyCard } from '@/components/CommunityThreadReply';
import { EditConversation } from '@/components/ConversationSettings';
import { replyPolicyLabel } from '@/lib/conversation-settings';
import { commentGifUrl, sparkReplyPath } from '@/lib/spark-comments';
import { ReplyComposer, handleName, type ReplyTarget } from '@/components/CommunityReplyComposer';
import { hasNativeShare, publicShareUrl, shareContent } from '@/lib/share-studio';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { DeletePostDialog } from '@/components/DeletePostDialog';
import { SPARK_LIMIT, countSparkCharacters } from '@/lib/sparks';
import { useState, useRef, useEffect } from 'react';
import { Link, Navigate, useParams, useNavigate, useLocation, useLoaderData } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft, Bookmark, CheckCircle2, Share, Sparkles,
} from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { ReplyPageButton, ReplyPageFooter } from '@/components/ReplyPageButton';
import AppealModal from '@/components/AppealModal';
import { groupReplies, usePostDetail, useReplies, type CommunityPostDetail, type CommunityReply } from '@/hooks/useCommunityPost';
import { community_post } from 'virtual:content';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow } from 'date-fns';

interface ThreadLoaderData {
  canonical?: string;
  preview: { title: string; description: string; image: string } | null;
  post?: CommunityPostDetail;
  replies?: CommunityReply[];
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
      {!session && !isClosed && <Link className="text-primary underline" to={joinPath('/community/post/' + postId)}>Join free to vote</Link>}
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

// ── Main page ─────────────────────────────────────────────────────────────────

export default function PostThreadPage() {
  const loader = useLoaderData() as ThreadLoaderData | undefined;
  const { id } = useParams<{ id: string }>();
  const { session, isPending } = useSession();
  const navigate = useNavigate();
  const postId = id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) ? Number(id) : null;

  const { post: livePost, loading: postLoading, error: postError, reload: reloadPost, setPost } = usePostDetail(postId, session?.user.id);
  const error = postId ? postError : 'Not found';
  const [sort, setSort] = useState<'chrono' | 'liked'>('chrono');
  const location = useLocation();
  const { hash, pathname } = location;
  const fromFeed = typeof location.state?.fromFeed === 'string' && /^\/(?:community)?(?:\?[^#]*)?$/.test(location.state.fromFeed) ? location.state.fromFeed : null;
  const fromCircles = typeof location.state?.fromCircles === 'string' && /^\/circles(?:\?q=[^#&]*)?$/.test(location.state.fromCircles) ? location.state.fromCircles : null;
  const anchor = /^#reply-([1-9]\d*)$/.exec(hash);
  const thread = useReplies(postId, sort, session?.user.id, anchor && Number.isSafeInteger(+anchor[1]) ? +anchor[1] : undefined);
  const { replies: liveReplies, loading: repliesLoading, error: repliesError, reload: reloadReplies, setReplies } = thread;
  useEffect(() => {
    const changed = (event: Event) => { if ((event as CustomEvent<number>).detail === postId) { reloadPost(); reloadReplies(); } };
    window.addEventListener('spellful:thread-changed', changed);
    return () => window.removeEventListener('spellful:thread-changed', changed);
  }, [postId, reloadPost, reloadReplies]);
  // The public snapshot covers only the first paint. Never reuse it across
  // accounts, reorders, mutations or a denied read from the existing hooks.
  const [initial, setInitial] = useState(() => loader?.post ? loader : null);
  useEffect(() => {
    if (initial && (session || error || sort !== 'chrono' || initial?.post?.id !== postId || (!postLoading && !repliesLoading))) {
      setInitial(null);
    }
  }, [initial, session, error, sort, postId, postLoading, repliesLoading]);
  const snapshot = !session && !error && initial?.post?.id === postId ? initial : null;
  const post = livePost ?? (postLoading ? snapshot?.post : null);
  const replies = repliesLoading && !repliesError && sort === 'chrono' ? snapshot?.replies ?? liveReplies : liveReplies;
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
  const reactionConsumed = useRef(false);
  const requestedReaction = !reactionConsumed.current && !replyTo && session
    && location.state?.reactionViewer === session.user.id
    && ['🌙', '✨', '🕯️'].includes(location.state?.reaction)
    ? location.state.reaction as string : undefined;
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const focusComposer = useRef(false);
  function focusReply(target: ReplyTarget | null) {
    if (!postId) return;
    if (!session) { navigate(joinPath(target ? sparkReplyPath(postId, target.id) : '/community/post/' + postId)); return; }
    // A new target remounts its own saved draft. Focus the new field, even
    // if the reader has scrolled to a reply far down the thread.
    if (target?.id === replyTo?.id) {
      revealComposer();
    } else {
      focusComposer.current = true;
      setReplyTo(target);
    }
  }
  function revealComposer() {
    fieldRef.current?.focus({ preventScroll: true });
    fieldRef.current?.scrollIntoView({ block: 'center' });
  }
  useEffect(() => {
    const draft = window.history.state?.replyDraft;
    setReplyTo(draft?.postId === postId && draft.viewer === session?.user.id ? draft.replyTo : null);
    focusComposer.current = (draft?.postId === postId && draft.viewer === session?.user.id)
      || (!!session && location.state?.reactionViewer === session.user.id && ['🌙', '✨', '🕯️'].includes(location.state?.reaction));
    postedReply.current = null;
  }, [postId, session?.user.id]);
  useEffect(() => {
    if (focusComposer.current && fieldRef.current) {
      focusComposer.current = false;
      revealComposer();
      if (requestedReaction) {
        reactionConsumed.current = true;
        // The composer has already restored its scoped draft. Do not append
        // the same symbol again after returning from a nested reply or reload.
        const state = window.history.state;
        if (state?.usr?.reactionViewer === session?.user.id) {
          window.history.replaceState({ ...state, usr: { ...state.usr, reaction: undefined, reactionViewer: undefined } }, '');
        }
      }
    }
  }, [replyTo, post?.id, session?.user.id]);
  const [shareToast, setShareToast] = useState('');
  useEffect(() => {
    if (!shareToast) return;
    const timer = setTimeout(() => setShareToast(''), 2200);
    return () => clearTimeout(timer);
  }, [shareToast]);

  const [muting, setMuting] = useState(false);
  const [muteStatus, setMuteStatus] = useState('');
  const [appealOpen, setAppealOpen] = useState(false);
  const threadRef = useRef<HTMLElement>(null);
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
      setInitial(null);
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
    const url = publicShareUrl(new URL(pathname, window.location.href).href);
    try {
      if (hasNativeShare()) {
        const result = await shareContent({ title: post?.title, url });
        if (result.method === 'clipboard') setShareToast('Link copied');
      } else if (typeof navigator.share === 'function') {
        await navigator.share({ title: post?.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShareToast('Link copied');
      }
    } catch (failure) {
      if (!(failure instanceof Error && failure.name === 'AbortError')) {
        setShareToast('Use the post menu to copy the link.');
      }
      return;
    }
    if (session && post?.id) {
      void fetch('/api/community/posts/' + post.id + '/share', {
        method: 'POST', credentials: 'include',
      }).catch(() => { /* Counting shares is best effort. */ });
    }
  };

  // ── Build threaded reply tree ─────────────────────────────────────────────

  const spark = post?.type === 'spark';
  const sparkAuthor = post ? handleName(post) : undefined;
  const visibleReplies = new Map(replies.map(reply => [reply.id, reply]));
  const branches = replies === liveReplies ? thread.groups : groupReplies(replies);
  const updateReply = (reply: CommunityReply) => setReplies(items => items.map(item => item.id === reply.id ? reply : item));
  const buildTree = (parentId = 0, depth = 0): React.ReactNode[] => {
    return (branches.get(parentId) ?? []).map((r) => (
        <ReplyCard
          key={r.id}
          reply={r}
          isAccepted={post?.acceptedReplyId === r.id}
          isPostAuthor={session?.user?.id === post?.userId}
          postType={post?.type ?? 'discussion'}
          postId={post?.id ?? 0}
          sparkContext={sparkAuthor && post ? {
            original: sparkAuthor,
            parent: visibleReplies.has(parentId) ? handleName(visibleReplies.get(parentId)!) : sparkAuthor,
            audience: post.audience, allowReshares:post.allowReshares,
            locked: post.canReply === false || post.isLocked,
            canInteract: !!session,
          } : undefined}
          onUpdate={updateReply}
          onAccept={acceptAnswer}
          onReplyTo={focusReply}
          onDeleted={handleReplyDeleted}
          currentUserId={session?.user?.id}
          depth={depth}
        >
          {branches.has(r.id) && buildTree(r.id, depth + 1)}
          {thread.hasMore(r) && <div className="border-b border-border/70 pl-14 pr-4">
            <ReplyPageButton thread={thread} parent={r} />
          </div>}
        </ReplyCard>
      ));
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const preview = error ? null : loader?.preview;
  const pageTitle = preview?.title ?? 'Spellful';
  const description = preview?.description ?? 'Open in Spellful.';
  const canonical = preview ? loader?.canonical : undefined;
  const art = preview?.image;
  const hasArtwork = Boolean(art && art !== '/airo-assets/images/pages/og-image');
  const image = canonical && art ? new URL(art, canonical).href : 'https://spellful.com/airo-assets/images/pages/og-image';
  const textCard = Boolean(canonical && art?.includes('/link-card.png'));
  const imageAlt = textCard ? description : hasArtwork ? pageTitle : 'Spellful logo';
  const locked = post?.isLocked || post?.canReply === false;

  const composer = post && <div className="border-b border-border">
    {(post.audience ?? 'public') === 'public' && !post.isHidden && <div className="px-4"><QuickReactions postId={post.id} viewer={session?.user.id} /></div>}
    {post.replyPolicy && post.replyPolicy !== 'everyone' &&
      <p className="px-4 pt-3 text-sm text-muted-foreground">{replyPolicyLabel(post.replyPolicy)}</p>}
    {!session && <section aria-labelledby="join-post" className="m-4 rounded-xl border border-primary/30 bg-card p-4">
      <h2 id="join-post" className="font-heading text-xl font-bold">{locked ? 'Find your people on Spellful' : 'Have something to add?'}</h2>
      <p className="mb-3 mt-1 text-sm text-muted-foreground">
        {locked ? 'Create a free account to save this post to your Grimoire.' : 'Create a free account to reply.'} We’ll bring you right back here.
      </p>
      {!locked && <AnswerBox postId={post.id} question={post.title} />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link className="social-primary" to={'/signup?redirect=' + encodeURIComponent(pathname + hash)}>{locked ? 'Create free account' : 'Join the conversation'}</Link>
        <span className="text-sm text-muted-foreground">Already a member? <Link className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline" to={signInPath}>Sign in</Link></span>
      </div>
    </section>}
    {session && (
      <ReplyComposer
        permalink
        initialReaction={requestedReaction}
        key={post.id}
        fieldRef={fieldRef}
        sparkAuthor={spark ? sparkAuthor : undefined}
        canFollowUp={!spark && session?.user?.id === post.userId}
        postId={post.id}
        replyTo={replyTo}
        onClear={() => setReplyTo(null)}
        onSubmitted={replyId => {
          postedReply.current = replyId ?? null;
          thread.showReply(replyId);
          setPost(current => current?.id === post.id ? { ...current, replyCount: current.replyCount + 1 } : current);
        }}
        isLocked={post.isLocked || post.canReply === false}
      />
    )}
  </div>;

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
        <meta property="og:image:alt" content={imageAlt}/>
        {textCard && <meta property="og:image:type" content="image/png"/>}
        {textCard && <meta property="og:image:width" content="1200"/>}
        {textCard && <meta property="og:image:height" content="630"/>}
        <meta name="twitter:card" content={hasArtwork ? 'summary_large_image' : 'summary'}/>
        <meta name="twitter:image" content={image}/><meta name="twitter:image:alt" content={imageAlt}/>
        <meta name="twitter:title" content={pageTitle}/><meta name="twitter:description" content={description}/>
        {canonical && <link rel="canonical" href={canonical}/>}
        {canonical && <meta property="og:url" content={canonical}/>}
        <meta name="robots" content="noindex" />
      </Helmet>

      <CommunityShell thread viewer={session?.user.id} username={(session?.user as {username?: string})?.username} image={session?.user.image} mainRef={threadRef} className="spark-comments">
        <div className="spark-comments-header sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md md:top-20">
          <div className="flex h-14 items-center justify-between px-4">
            <Link to={fromFeed ?? "/community"} onClick={event => { if (fromFeed && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(-1); } }} aria-label="Back to Community" className="-ml-2 flex min-h-11 items-center gap-3 px-2 hover:text-primary">
              <ArrowLeft size={20} aria-hidden="true" /><h1 className="font-heading text-2xl font-bold">Post</h1>
            </Link>
            {fromActivity ? <button type="button" className="min-h-11 text-sm text-primary" onClick={returnToActivity}>Back to Activity</button>
              : fromCircles ? <Link className="py-3 text-sm text-primary" to={fromCircles}>Back to Circles</Link>
              : post && <button type="button" onClick={sharePost} className="-mr-2 grid size-11 place-items-center text-muted-foreground hover:text-primary"
                aria-label="Share link"><Share size={18} /></button>}
          </div>
        </div>
        {shareToast && <p role="status" className="fixed inset-x-0 bottom-20 z-50 mx-auto w-fit rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground">{shareToast}</p>}

        <div className="pb-12">
          {postLoading && !post ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <p role="status" className="text-sm text-muted-foreground">{error === 'Not found' ? community_post.notFoundText : error}</p>
              {error !== 'Not found' && <Button variant="outline" size="sm" className="mt-4 mr-2" onClick={reloadPost}>Try again</Button>}
              {fromActivity
                ? <Button variant="outline" size="sm" className="mt-4" onClick={returnToActivity}>Return to Activity</Button>
                : <Button asChild variant="outline" size="sm" className="mt-4"><Link to="/community">{community_post.backToCommunityLabel}</Link></Button>}
            </div>
          ) : post ? (
            <PostCard key={post.id} variant="detail" post={post} canInteract={!!session}
              menu={<>
                    {spark && <DropdownMenuItem asChild>
                      <Link to={session ? '/messages?sharePost=' + post.id : signInPath}>Send in a message</Link>
                    </DropdownMenuItem>}
                    {!spark && post.audience === 'public' && !post.isHidden && <DropdownMenuItem asChild>
                      <Link to={'/community/new?quote=' + post.id}>Quote post</Link>
                    </DropdownMenuItem>}
                    {spark && post.canPinWelcome && <DropdownMenuItem onSelect={async()=>{
                      try {
                        const r=await fetch('/api/admin/community/posts/'+post.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({welcomePinned:!post.welcomePinned})});
                        if (!r.ok) throw Error();
                        setPinStatus(post.welcomePinned ? 'Welcome unpinned.' : 'Welcome pinned to For You.');reloadPost();
                      } catch {setPinStatus('Couldn’t update the welcome pin.');}
                    }}>{post.welcomePinned ? 'Unpin welcome' : 'Pin as public welcome'}</DropdownMenuItem>}
                    {spark && session?.user.id === post.userId && <DropdownMenuItem onSelect={()=>setEditingSettings(true)}>Edit conversation settings</DropdownMenuItem>}
                    {session && <DropdownMenuItem disabled={muting} onSelect={toggleConversationMute}>{post.muted ? 'Unmute conversation alerts' : 'Mute conversation alerts'}</DropdownMenuItem>}
                    {session?.user.id === post.userId ? <>
                      <DropdownMenuItem onSelect={() => { setPostEditTitle(post.title); setPostEditBody(post.body); setPostEditError(false); setPostEditMode(true); }}>Edit Post</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setPostConfirmDelete(true)}>Delete Post</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setAppealOpen(true)}>Appeal moderation decision</DropdownMenuItem>
                    </> : !session && <DropdownMenuItem asChild><Link to={signInPath}>Sign in to report</Link></DropdownMenuItem>}
                  </>}
              poll={post.poll && <PollBlock poll={post.poll} postId={post.id} onVoted={reloadPost} />}
              extra={<>
                {muteStatus && <p role="status" className="text-xs text-muted-foreground">{muteStatus}</p>}
                {editingSettings && <EditConversation post={post} onDone={() => { setEditingSettings(false); reloadPost(); }} />}
                {pinStatus && <p role="status">{pinStatus}</p>}

                {bookmarkError && <p role="alert" className="text-sm">Couldn’t update your Grimoire. Try again.</p>}
              </>}
              onReply={() => focusReply(null)} onShare={sharePost}
              bookmark={spark ? undefined : <button type="button" disabled={bookmarkPending} aria-pressed={post.bookmarked}
                aria-label={post.bookmarked ? 'Remove from Grimoire' : 'Save post to Grimoire'} onClick={toggleBookmark}>
                <Bookmark size={18} className={post.bookmarked ? 'fill-current' : ''} />
              </button>}
              onFavorite={reaction => setPost(current => current?.id === post.id ? { ...current, ...reaction } : current)}
              onSave={bookmarked => setPost(current => current?.id === post.id ? { ...current, bookmarked } : current)}
              onReshare={result => setPost(current => current?.id === post.id ? { ...current, ...result } : current)}
            />
          ) : null}

          {composer}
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
                className="space-y-4 border-b border-border p-4"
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

          {appealOpen && post && <AppealModal targetType="post" targetId={post.id} onClose={() => setAppealOpen(false)} />}
          {post && missingReply && <p role="status" className="px-4 py-2 text-sm text-muted-foreground">
            That reply is unavailable. You can still read the conversation.
            {fromActivity && <button type="button" onClick={returnToActivity} className="ml-2 min-h-11 text-primary underline">Return to Activity</button>}
          </p>}
          {/* ── Replies ── */}
          {post && (
            <section aria-label="Replies">
              <div className={spark ? "sr-only" : "flex items-center justify-between border-b border-border px-4 py-2"}>
                <h2 className="font-sans text-sm font-semibold text-foreground">
                  {post.replyCount >= VISIBLE_COUNT ? post.replyCount + ' replies' : 'Replies'}
                </h2>
                <div className="flex items-center gap-1">
                  {!spark && (['chrono', 'liked'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSort(s)} aria-pressed={sort === s}
                      className={`min-h-10 px-3 text-xs font-semibold transition-colors ${
                        sort === s ? 'text-primary underline underline-offset-4' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {s === 'chrono' ? community_post.sortOldest : community_post.sortTop}
                    </button>
                  ))}
                </div>
              </div>

              {answerError && <p role="alert" className="px-4 py-3 text-sm">Couldn’t accept the answer. Try again.</p>}
              {repliesLoading && !replies.length && !snapshot?.replies ? (
                <div className="space-y-3" role="status" aria-label="Loading replies">
                  {[...Array(3)].map((_, i) => <Skeleton key={i} className="mx-4 h-16" />)}
                </div>
              ) : repliesError ? (
                <p role="status" className="px-4 py-3 text-sm">Couldn’t load replies. <button type="button" onClick={reloadReplies} className="text-primary underline">Try again</button></p>
              ) : replies.length === 0 ? (
                <div className="p-6 text-center">
                  <Sparkles className="w-6 h-6 text-primary/40 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">{locked ? 'No replies yet.' : community_post.noRepliesText}</p>
                </div>
              ) : (
                <div className="spark-comment-thread">
                  {buildTree()}
                </div>
              )}
              {!repliesLoading && !repliesError && <div className="px-2"><ReplyPageFooter thread={thread} /></div>}
            </section>
          )}

          {post && !spark && !post.isLocked && session?.user?.id === post.userId && (
            <Link
              to={`/tarot?followUp=${post.id}`}
              className="inline-flex min-h-11 items-center gap-2 px-4 text-sm text-primary hover:underline"
            >
              <Sparkles className="h-4 w-4" /> Draw tarot for a follow-up
            </Link>
          )}
        </div>
      </CommunityShell>
    </>
  );
}
