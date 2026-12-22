import { feel } from '@/lib/sensory';
import { uploadedMediaUrl } from '@/lib/native-api';
import { isOwlReport } from '@/lib/spellful-owl';
import type { FeedReply } from '@/hooks/useCommunity';
import { profileAvatar } from '@/lib/default-avatars';
import { useCommunitySubmission } from '@/lib/use-community-submission';
import { useState, useEffect, useId, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router';
import { SparkAttachments, useSparkAttachments } from './SparkAttachments';
import { ReplyGif } from './ReplyGif';
import { useSession } from '@/lib/auth/auth-client';
import { ArrowUp, Plus, Send, X, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CommentGifPicker } from '@/components/CommentGifPicker';
import { useCommentGifsEnabled } from '@/hooks/useCommentGifsEnabled';
import { CommentLinkPreview } from '@/components/CommentLinkPreview';
import { commentUrl } from '@/lib/comment-links';
import { SPARK_COMMENT_LIMIT, commentGifUrl } from '@/lib/spark-comments';
import { countSparkCharacters } from '@/lib/sparks';
import type { CommunityReply } from '@/hooks/useCommunityPost';
import { community_post } from 'virtual:content';

export type ReplyTarget = Pick<CommunityReply, 'id' | 'authorName' | 'authorUsername'>;
export const handleName = (author: { authorUsername: string | null; authorName: string | null }) =>
  author.authorUsername ? `@${author.authorUsername}` : author.authorName ?? 'Unknown member';

export function CommentHandle({ name }: { name: string }) {
  return name.startsWith('@') ? <Link className="underline" to={'/u/' + encodeURIComponent(name.slice(1))}>{name}</Link> : <>{name}</>;
}

type ReplyComposerProps = {
  permalink?: boolean;
  initialReaction?: string;
  postId: number;
  replyTo: ReplyTarget | null;
  sparkAuthor?: string;
  fieldRef: React.RefObject<HTMLTextAreaElement | null>;
  onClear: () => void;
  onClose?: () => void;
  onSubmitted: (replyId?: number, reply?: FeedReply) => void;
  isLocked: boolean;
  canFollowUp: boolean;
};

export function ReplyComposer(props: ReplyComposerProps) {
  const { session } = useSession();
  return <ReplyDraft key={JSON.stringify([session?.user.id, props.postId, props.replyTo?.id])} {...props} />;
}

function ReplyDraft({
  permalink = false,
  initialReaction,
  postId,
  replyTo,
  onClear,
  onSubmitted,
  isLocked,
  canFollowUp,
  sparkAuthor,
  fieldRef,
  onClose,
}: ReplyComposerProps) {
  const countId = useId();
  const optionsId = useId();
  const gifPickerId = useId();
  const gifButton = useRef<HTMLButtonElement>(null);
  const lock = useRef(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [body, setBody] = useState('');
  const { submitBody, markSubmitted } = useCommunitySubmission();
  const [submitting, setSubmitting] = useState(false);
  const [followUp, setFollowUp] = useState(false);
  const [error, setError] = useState('');
  const [gifOpen, setGifOpen] = useState(false);
  const [removedPreview, setRemovedPreview] = useState<string | null>(null);
  const activeLink = commentUrl(body)?.href || null;
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const { session } = useSession();
  const gifsEnabled = useCommentGifsEnabled(session?.user.id);
  const photos = useSparkAttachments(Boolean(session?.user.id && !isLocked));
  const photosReady = !photos.busy && !photos.replacement && photos.uploads.every(upload => upload.state === 'ready') && !(gifUrl && photos.uploads.length);
  const location = useLocation();
  const draftKey = session?.user.id ? `reply-draft:${session.user.id}:${postId}:${replyTo?.id ?? 'root'}` : '';
  const [loadedKey, setLoadedKey] = useState('');
  useEffect(() => {
    let draft;
    try { draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null'); } catch { /* optional storage */ }
    photos.restoreReady(draft?.photos);
    const restored = draft?.body || '';
    setBody(initialReaction ? [restored, initialReaction].filter(Boolean).join(' ') : restored);
    setGifUrl(commentGifUrl(draft?.gifUrl)); setRemovedPreview(draft?.removedPreview || null); setLoadedKey(draftKey);
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || draftKey !== loadedKey) return;
    try { sessionStorage.setItem(draftKey, JSON.stringify({body, gifUrl, removedPreview,
      photos: photos.uploads.filter(u => u.state === 'ready').map(u => ({ id: u.id, kind: u.kind, name: u.file.name, description: u.description }))})); } catch { /* optional storage */ }
  }, [draftKey, loadedKey, body, gifUrl, removedPreview, photos.uploads]);
  const navigate = useNavigate();
  const privateReport = isOwlReport(body);
  const count = countSparkCharacters(body);
  const tooLong = !!sparkAuthor && count > SPARK_COMMENT_LIMIT;
  const submit = async () => {
    const trimmed = body.trim();
    if ((!trimmed && !gifUrl && !photos.uploads.length) || !photosReady || lock.current || tooLong) return;
    lock.current = true;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`/api/community/posts/${postId}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: submitBody({ body, suppressLinkPreview: !!activeLink && activeLink === removedPreview, gifUrl: gifUrl ?? undefined, mediaIds: photos.uploads.map(upload => upload.id), mediaDescriptions: photos.uploads.some(file => file.description) ? photos.uploads.map(file => file.description || '') : undefined, parentId: replyTo?.id ?? null, followUp: canFollowUp && !replyTo && followUp }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(data.error ?? 'Could not post your reply.');
      }
      const created = await res.json();
      markSubmitted();
      try { sessionStorage.removeItem(draftKey); } catch { /* optional storage */ }
      photos.restoreReady([]);
      setBody('');
      setRemovedPreview(null);
      setGifUrl(null);
      setGifOpen(false);
      setFollowUp(false);
      if (created.privateReport) { navigate('/community/notifications'); return; }
      if (Number.isSafeInteger(created.id) && created.id > 0) feel('post');
      onSubmitted(created.id, created.reply);
      onClear();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not post your reply.');
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const input = fieldRef.current;
    if ((!sparkAuthor && !permalink) || !input || globalThis.CSS?.supports?.('field-sizing', 'content')) return;
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  }, [body, sparkAuthor, fieldRef, permalink, isLocked]);

  if (isLocked) {
    return (
      <div className={`flex items-center justify-center gap-2 p-4 text-center text-sm text-muted-foreground ${permalink ? '' : 'rounded-xl border border-border bg-card'}`}>
        <Lock className="w-4 h-4" /> {community_post.lockedText}
      </div>
    );
  }

  const showCount = !!sparkAuthor && count >= SPARK_COMMENT_LIMIT - 40;
  const disabled = submitting || !photosReady || (!body.trim() && !gifUrl && !photos.uploads.length) || tooLong;
  const input = (<textarea
        ref={fieldRef}
        aria-label="Write a reply"
        readOnly={submitting}
        aria-describedby={showCount ? countId : undefined}
        aria-invalid={tooLong}
        value={body}
        onPaste={event => {
          if (!gifsEnabled || photos.uploads.length || submitting) return;
          const clipboard = event.clipboardData;
          const html = clipboard.getData('text/html');
          const source = html ? new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.getAttribute('src') : null;
          const url = commentGifUrl(source) || commentGifUrl(clipboard.getData('text/uri-list').trim()) || commentGifUrl(clipboard.getData('text/plain').trim());
          if (url) { event.preventDefault(); setGifUrl(url); }
        }}
        onChange={event => {
          const value = event.target.value;
          const inserted = (event.nativeEvent as InputEvent).data?.trim();
          const url = gifsEnabled && !photos.uploads.length && commentGifUrl(inserted);
          if (url && inserted && value.includes(inserted)) {
            setGifUrl(url);
            const end = event.currentTarget.selectionStart;
            const start = value.lastIndexOf(inserted, end);
            setBody(value.slice(0,start) + value.slice(start + inserted.length));
          } else setBody(value);
        }}
        placeholder={gifUrl || photos.uploads.length ? 'Add a message (optional)…' : permalink ? 'Post your reply...' : sparkAuthor ? 'Write a reply…' : community_post.replyPlaceholder}
        rows={sparkAuthor || permalink ? 1 : 4}
        className={permalink
          ? 'min-h-11 max-h-[35dvh] min-w-0 flex-1 resize-none scroll-my-24 bg-transparent py-2.5 text-base leading-6 text-foreground placeholder:text-muted-foreground [field-sizing:content] focus:outline-none focus-visible:ring-1 focus-visible:ring-primary'
          : 'w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary'}
      />);
  const gifAction = gifsEnabled && <button ref={gifButton} type="button" aria-label={gifUrl ? 'Change GIF' : 'Choose a GIF'}
    aria-expanded={gifOpen} aria-controls={gifOpen ? gifPickerId : undefined} data-selected={!!gifUrl}
    disabled={submitting || photos.busy || !!photos.replacement || photos.uploads.length > 0}
    onClick={() => setGifOpen(open => !open)}>
    <span aria-hidden="true" className="rounded border border-current px-1 text-xs font-semibold">GIF</span>
  </button>;
  const mediaHint = gifUrl ? <p className="text-xs text-muted-foreground">Remove the GIF to add photos or a video. Your message stays.</p>
    : photos.uploads.length > 0 && gifsEnabled ? <p className="text-xs text-muted-foreground">Remove your photos or video to choose a GIF. Your message stays.</p> : null;
  const gifPicker = gifsEnabled && gifOpen && !photos.uploads.length && <div onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); setGifOpen(false); gifButton.current?.focus(); }
  }}><CommentGifPicker id={gifPickerId} onPick={url => {
    if (submitting || photos.uploads.length) return;
    const selected = commentGifUrl(url);
    if (!selected) return;
    setGifUrl(selected); setGifOpen(false); fieldRef.current?.focus({ preventScroll: true });
  }} /></div>;
  const gifPreview = gifUrl && <div className="mb-2"><ReplyGif url={gifUrl} /><button type="button"
    disabled={submitting} onClick={() => { setGifUrl(null); fieldRef.current?.focus({ preventScroll: true }); }}
    className="min-h-11 text-xs">Remove GIF</button></div>;
  const followUpOption = canFollowUp && !replyTo && (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" checked={followUp} onChange={event => setFollowUp(event.target.checked)} />
      Post an author follow-up
    </label>
  );
  if (sparkAuthor || permalink) return <section
    className={permalink ? 'flex items-start gap-2.5 px-4 py-3' : 'thread-editor'} aria-label="Inline reply">
    <img className={permalink ? 'mt-1 size-9 shrink-0 rounded-full object-cover' : 'thread-editor-avatar'}
      src={uploadedMediaUrl(profileAvatar(session?.user.image, (session?.user as {avatarPreset?:string})?.avatarPreset))} alt=""/>
    <div className="thread-editor-content flex-1">
      {(replyTo || (!permalink && sparkAuthor)) && <div className="thread-recipient"><span>Replying to <CommentHandle name={replyTo ? handleName(replyTo) : sparkAuthor ?? ''}/></span>
        {(onClose || replyTo) && <button aria-label="Close reply" disabled={submitting} onClick={onClose || onClear}><X size={15}/></button>}
      </div>}
      <div className={permalink ? 'flex items-center' : 'thread-entry'}>
        {!permalink && <button type="button" aria-label="Reply options" aria-expanded={optionsOpen} onClick={() => setOptionsOpen(open => !open)}><Plus size={18}/></button>}
        {input}
        {permalink ? <>
          <button type="button" aria-label="Reply options" aria-controls={optionsId} aria-expanded={optionsOpen}
            className="grid size-11 shrink-0 place-items-center text-muted-foreground hover:text-primary aria-expanded:text-primary"
            onClick={() => setOptionsOpen(open => !open)}>
            {optionsOpen ? <X size={18}/> : <Plus size={18}/>}
          </button>
          <Button type="button" size="sm" className="rounded-full font-semibold" disabled={disabled}
            aria-label={privateReport ? 'Send private report' : error ? 'Retry reply' : followUp ? 'Post follow-up' : 'Reply'} onClick={submit}>
            {submitting ? community_post.postingLabel : privateReport ? 'Send' : error ? 'Retry' : followUp ? 'Post' : 'Reply'}
          </Button>
        </> : <>
          {gifAction}
          <button type="button" className="thread-send" aria-label={privateReport ? 'Send private report' : error ? 'Retry reply' : 'Send reply'} disabled={disabled} onClick={submit}><ArrowUp size={18}/></button>
        </>}
      </div>
      {sparkAuthor && /^@(?:hexley|spellbot)(?:\s|$)/i.test(body) && !privateReport && <p className="text-xs text-muted-foreground"><Link to="/community/help/faq#hexley-commands" className="text-primary underline">Hexley’s commands</Link> · Try @hexley blessing</p>}
      {privateReport && <p className="text-sm text-primary" role="status">Only the Spellful team receives this report.</p>}
      {showCount && <small id={countId} aria-invalid={tooLong}>{count} / {SPARK_COMMENT_LIMIT}</small>}
      <div id={optionsId} hidden={permalink && !optionsOpen && !photos.uploads.length && !gifOpen && !gifUrl}
        className={permalink ? 'text-muted-foreground [&_.spark-draft-media-buttons]:flex-wrap' : undefined}>
        <SparkAttachments attachments={photos} disabled={submitting || !!gifUrl} ariaLabel="Reply attachments" actions={permalink && gifAction} />
        {mediaHint}
        {optionsOpen && sparkAuthor && <div className="thread-extras">
          <details><summary>Post options</summary><Link to="/community/new?kind=discussion" onClick={() => window.history.replaceState({...window.history.state, replyDraft:{postId,replyTo,viewer:session?.user.id}}, '')} state={{ discussionBody: body, discussionAudience: 'coven', handoff: true, attachmentNote: photos.uploads.length || gifUrl ? 'Your attachments stay in your reply draft.' : '', returnTo: location.pathname + location.search + location.hash }}>Continue in Forums</Link></details>
        </div>}
        {gifPicker}
        {gifPreview}
      </div>
      {followUpOption}
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
      {sparkAuthor && activeLink && activeLink !== removedPreview && <CommentLinkPreview text={body} onRemove={() => setRemovedPreview(activeLink)} />}
    </div>
  </section>;

  return <div className="rounded-xl border border-border bg-card p-4">
    {replyTo && <div className="flex items-center justify-between mb-2 text-xs">
      <span>Replying to <CommentHandle name={handleName(replyTo)}/></span><button onClick={onClear} aria-label="Clear reply target"><X size={16}/></button>
    </div>}
    {followUpOption}
    {error && <p role="alert">{error}</p>}
    {input}
    <SparkAttachments attachments={photos} disabled={submitting || !!gifUrl} ariaLabel="Reply attachments" actions={gifAction} />
    {mediaHint}
    {gifPicker}
    {gifPreview}
    <div className="flex justify-end mt-2"><Button size="sm" disabled={disabled} onClick={submit}><Send size={14}/>
      {privateReport ? 'Send private report' : submitting ? community_post.postingLabel : followUp ? 'Post follow-up' : community_post.postReplyLabel}
    </Button></div>
  </div>;
}
