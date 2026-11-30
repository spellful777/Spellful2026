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
import { CommentLinkPreview } from '@/components/CommentLinkPreview';
import { commentUrl } from '@/lib/comment-links';
import { SPARK_COMMENT_LIMIT, COMMENT_GIF_SETTING, commentGifUrl } from '@/lib/spark-comments';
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
  const [gifsEnabled, setGifsEnabled] = useState(false);
  const { session } = useSession();
  const photos = useSparkAttachments(Boolean(session?.user.id && !isLocked));
  const photosReady = !photos.busy && photos.uploads.every(upload => upload.state === 'ready');
  const location = useLocation();
  const draftKey = session?.user.id ? `reply-draft:${session.user.id}:${postId}:${replyTo?.id ?? 'root'}` : '';
  const [loadedKey, setLoadedKey] = useState('');
  useEffect(() => {
    let draft;
    try { draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null'); } catch { /* optional storage */ }
    photos.restoreReady(draft?.photos);
    setBody(draft?.body || ''); setGifUrl(draft?.gifUrl || null); setRemovedPreview(draft?.removedPreview || null); setLoadedKey(draftKey);
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || draftKey !== loadedKey) return;
    try { sessionStorage.setItem(draftKey, JSON.stringify({body, gifUrl, removedPreview,
      photos: photos.uploads.filter(u => u.state === 'ready').map(u => ({ id: u.id, kind: u.kind, name: u.file.name }))})); } catch { /* optional storage */ }
  }, [draftKey, loadedKey, body, gifUrl, removedPreview, photos.uploads]);
  const navigate = useNavigate();
  const privateReport = isOwlReport(body);
  const count = countSparkCharacters(body);
  const tooLong = !!sparkAuthor && count > SPARK_COMMENT_LIMIT;
  useEffect(() => {
    if (!sparkAuthor) return;
    const abort = new AbortController();
    let localEnabled = true;
    try { localEnabled = localStorage.getItem(COMMENT_GIF_SETTING) !== 'false'; } catch { /* Storage is optional. */ }
    fetch('/api/account/privacy-settings', { signal: abort.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!abort.signal.aborted) setGifsEnabled(data?.settings?.commentGifsEnabled ?? localEnabled);
      }).catch(() => { if (!abort.signal.aborted) setGifsEnabled(localEnabled); });
    return () => abort.abort();
  }, [sparkAuthor]);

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
        body: submitBody({ body, suppressLinkPreview: !!activeLink && activeLink === removedPreview, gifUrl: gifUrl ?? undefined, mediaIds: photos.uploads.map(upload => upload.id), parentId: replyTo?.id ?? null, followUp: canFollowUp && !replyTo && followUp }),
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
    if (!sparkAuthor || !input || CSS.supports('field-sizing', 'content')) return;
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  }, [body, sparkAuthor, fieldRef]);

  if (isLocked) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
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
          if (!sparkAuthor || !gifsEnabled) return;
          const clipboard = event.clipboardData;
          const html = clipboard.getData('text/html');
          const source = html ? new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.getAttribute('src') : null;
          const url = commentGifUrl(source) || commentGifUrl(clipboard.getData('text/uri-list').trim()) || commentGifUrl(clipboard.getData('text/plain').trim());
          if (url) { event.preventDefault(); setGifUrl(url); }
        }}
        onChange={event => {
          const value = event.target.value;
          const inserted = (event.nativeEvent as InputEvent).data?.trim();
          const url = sparkAuthor && gifsEnabled && commentGifUrl(inserted);
          if (url && inserted && value.includes(inserted)) {
            setGifUrl(url);
            const end = event.currentTarget.selectionStart;
            const start = value.lastIndexOf(inserted, end);
            setBody(value.slice(0,start) + value.slice(start + inserted.length));
          } else setBody(value);
        }}
        placeholder={sparkAuthor ? "Write a reply…" : community_post.replyPlaceholder}
        rows={sparkAuthor ? 1 : 4}
        className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary"
      />);
  if (sparkAuthor) return <section className="thread-editor" aria-label="Inline reply">
    <img className="thread-editor-avatar" src={uploadedMediaUrl(profileAvatar(session?.user.image, (session?.user as {avatarPreset?:string})?.avatarPreset))} alt=""/>
    <div className="thread-editor-content">
      <div className="thread-recipient"><span>Replying to <CommentHandle name={replyTo ? handleName(replyTo) : sparkAuthor}/></span>
        {(onClose || replyTo) && <button aria-label="Close reply" disabled={submitting} onClick={onClose || onClear}><X size={15}/></button>}
      </div>
      <div className="thread-entry">
        <button type="button" aria-label="Reply options" aria-expanded={optionsOpen} onClick={() => setOptionsOpen(open => !open)}><Plus size={18}/></button>
        {input}
        {gifsEnabled && <button ref={gifButton} type="button" aria-label={gifUrl ? 'Change GIF' : 'Choose a GIF'}
          aria-expanded={gifOpen} aria-controls={gifOpen ? gifPickerId : undefined} disabled={submitting}
          onClick={() => setGifOpen(open => !open)}>
          <span aria-hidden="true" className="rounded border border-current px-1 text-xs font-semibold">GIF</span>
        </button>}
        <button type="button" className="thread-send" aria-label={privateReport ? 'Send private report' : error ? 'Retry reply' : 'Send reply'} disabled={disabled} onClick={submit}><ArrowUp size={18}/></button>
      </div>
      {/^@(?:hexley|spellbot)(?:\s|$)/i.test(body) && !privateReport && <p className="text-xs text-muted-foreground"><Link to="/community/help/faq#hexley-commands" className="text-primary underline">Hexley’s commands</Link> · Try @hexley blessing</p>}
      <SparkAttachments attachments={photos} disabled={submitting} photosOnly />
      {privateReport && <p className="text-sm text-primary" role="status">Only the Spellful team receives this report.</p>}
      {showCount && <small id={countId} aria-invalid={tooLong}>{count} / {SPARK_COMMENT_LIMIT}</small>}
      {optionsOpen && <div className="thread-extras">
        <details><summary>Post options</summary><Link to="/community/new" onClick={() => window.history.replaceState({...window.history.state, replyDraft:{postId,replyTo,viewer:session?.user.id}}, '')} state={{ discussionBody: body, discussionAudience: 'coven', handoff: true, attachmentNote: photos.uploads.length || gifUrl ? 'Your attachments stay in your reply draft.' : '', returnTo: location.pathname + location.search + location.hash }}>Continue in Forums</Link></details>
      </div>}
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
      {gifsEnabled && gifOpen && <div onKeyDown={event => {
        if (event.key === 'Escape') { event.stopPropagation(); setGifOpen(false); gifButton.current?.focus(); }
      }}><CommentGifPicker id={gifPickerId} onPick={url => {
        setGifUrl(url); setGifOpen(false); gifButton.current?.focus();
      }} /></div>}
      {gifUrl && <div className="mb-2"><ReplyGif url={gifUrl} /><button onClick={() => setGifUrl(null)} className="min-h-11 text-xs">Remove GIF</button></div>}
      {sparkAuthor && activeLink && activeLink !== removedPreview && <CommentLinkPreview text={body} onRemove={() => setRemovedPreview(activeLink)} />}
    </div>
  </section>;

  return <div className="rounded-xl border border-border bg-card p-4">
    {replyTo && <div className="flex items-center justify-between mb-2 text-xs">
      <span>Replying to <CommentHandle name={handleName(replyTo)}/></span><button onClick={onClear} aria-label="Clear reply target"><X size={16}/></button>
    </div>}
      {canFollowUp && !replyTo && (
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={followUp} onChange={event => setFollowUp(event.target.checked)} />
          Post an author follow-up
        </label>
      )}
    {error && <p role="alert">{error}</p>}
    {input}
    <SparkAttachments attachments={photos} disabled={submitting} photosOnly />
    <div className="flex justify-end mt-2"><Button size="sm" disabled={disabled} onClick={submit}><Send size={14}/>
      {privateReport ? 'Send private report' : submitting ? community_post.postingLabel : followUp ? 'Post follow-up' : community_post.postReplyLabel}
    </Button></div>
  </div>;
}
