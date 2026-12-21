import { defaultReadingAudience, readingTopic } from '@/lib/spark-reading';
import { uploadedMediaUrl } from '@/lib/native-api';
import { OWL_NAME, OWL_PROFILE, OWL_TAG } from '@/lib/owl-identity';
import { isOwlReport } from '@/lib/spellful-owl';
import { ConversationSettings } from './ConversationSettings';
import { validReplyPolicy, type ReplyPolicy } from '@/lib/conversation-settings';
import { useCommunitySubmission } from '@/lib/use-community-submission';
import { profileAvatar } from '@/lib/default-avatars';
import { SPARK_TOPICS } from '@/lib/spark-topics';
import { loadSparkReadingDraft, clearSparkReadingDraft } from '@/lib/spark-reading-draft';
import { SparkReadingAttachment } from '@/components/SparkReadingAttachment';
import { usePostDetail, useReplies } from '@/hooks/useCommunityPost';
import { OriginalSparkCard } from '@/components/SparkMediaGallery';
import { SparkAttachments, useSparkAttachments } from '@/components/SparkAttachments';
import { CommentGifPicker } from '@/components/CommentGifPicker';
import { ReplyGif } from '@/components/ReplyGif';
import { useComposerPrivacy } from '@/hooks/useCommentGifsEnabled';
import { commentGifUrl } from '@/lib/spark-comments';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Helmet } from '@dr.pogodin/react-helmet';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import type { FeedQuote } from '@/lib/feed-composer';
import { ArrowUp, Globe2, LoaderCircle, LockKeyhole, MapPin, UsersRound, X } from 'lucide-react';
import PostOptionsSheet from './PostOptionsSheet';
import { useCommunityCategories } from '@/hooks/useCommunity';
import { publishedFeed, SPARK_COMPOSE, type PublishedAudience } from '@/lib/community-navigation';
import { SPARK_LIMIT, countSparkCharacters } from '@/lib/sparks';
import { useSession } from '@/lib/auth/auth-client';

export default function SparkComposer({readingDraft,onClose,onPublished,onSignIn,inline,feedQuote}: {
  inline?: boolean; feedQuote?: FeedQuote;
  readingDraft?:string; onSignIn?:()=>void; onClose?:()=>void; onPublished?:(id:number, audience:PublishedAudience)=>void;
} = {}) {
  const { session, isPending } = useSession();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const gifPickerId = useId();
  const gifButton = useRef<HTMLButtonElement>(null);
  const { gifsEnabled, visibility } = useComposerPrivacy(session?.user.id);
  const [postLocation, setPostLocation] = useState('');
  const [addingLocation, setAddingLocation] = useState(false);
  const [params] = useSearchParams();
  const readingId = readingDraft || params.get('reading');
  // Only a dedicated forum link may select a forum. An inline draft never
  // inherits a destination from the page underneath it.
  const destination = !inline && !readingId ? params.get('forum') ?? '' : '';
  const { categories, loading: loadingForums } = useCommunityCategories(!!destination);
  const selectedForum = destination ? categories.find(c => c.slug === destination) : undefined;
  const [loadedDraft, setLoadedDraft] = useState<{id: string; reading: ReturnType<typeof loadSparkReadingDraft>} | null>(null);
  useEffect(() => {
    if (readingId) setLoadedDraft({id: readingId, reading: loadSparkReadingDraft(readingId)});
  }, [readingId]);
  const sourceReading = loadedDraft?.id === readingId ? loadedDraft.reading : null;
  const readingReady = !isPending && (!readingId || loadedDraft?.id === readingId);
  const [includeMeanings, setIncludeMeanings] = useState(false);
  const reading = sourceReading?.type === 'tarot' ? { ...sourceReading, includeInterpretations: includeMeanings } : sourceReading;
  const [topicChoice, setTopic] = useState<string | null>(null);
  const topic = topicChoice ?? readingTopic(reading);
  const quote = readingId ? 0 : feedQuote?.post ?? Number(params.get('quote'));
  const quotedPostId = Number.isSafeInteger(quote) && quote > 0 ? quote : undefined;
  const { post: original, loading: originalLoading, error: originalError, reload: reloadOriginal } = usePostDetail(quotedPostId ?? null, session?.user.id);
  const replyParam = readingId ? 0 : feedQuote?.reply ?? Number(params.get('quoteReply'));
  const quotedReplyId = Number.isSafeInteger(replyParam) && replyParam > 0 ? replyParam : undefined;
  const { replies, loading: repliesLoading, error: repliesError, reload: reloadReplies } = useReplies(quotedReplyId ? quotedPostId ?? null : null, 'chrono', session?.user.id);
  const quotedReply = replies.find(item => item.id === quotedReplyId);
  const recipient = quotedReply?.parentId ? replies.find(item => item.id === quotedReply.parentId)?.authorUsername : original?.authorUsername;
  const quoteLoading = !!quotedPostId && (originalLoading || (!!quotedReplyId && repliesLoading));
  const quoteUnavailable = !!quotedPostId && !quoteLoading && (!original || original.allowReshares !== true || (!!quotedReplyId && !quotedReply));
  const attachments = useSparkAttachments(Boolean(session && !quotedPostId && !readingId));
  const canPublish = !attachments.busy && !attachments.replacement &&
    (!!text.trim() || attachments.uploads.length > 0 || !!reading || !!gifUrl) &&
    !(gifUrl && (attachments.uploads.length > 0 || readingId || quotedPostId)) &&
    !quoteLoading && !quoteUnavailable && (!quotedReplyId || !!quotedReply) && (!readingId || !!reading) && (!quotedPostId || original?.allowReshares === true) && attachments.uploads.every(upload => upload.state === 'ready');
  const [audience, setAudience] = useState<'public' | 'coven'>(readingId ? 'coven' : 'public');
  const [policy,setPolicy] = useState<ReplyPolicy>('everyone');
  const [reshareChoice,setReshareChoice] = useState<boolean | null>(null);
  const allowReshares = reshareChoice ?? (audience === 'public');
  const draftSource = (quotedReplyId ? 'reply-' + quotedReplyId : quotedPostId) || 'post';
  const baseKey = readingId ? 'community:reading-caption:' + readingId :
    session?.user.id ? 'community:draft:' + session.user.id + ':' + draftSource : '';
  const draftKey = baseKey && destination ? baseKey + ':forum:' + destination : baseKey;
  const restored = useRef('');
  useEffect(() => {
    if (!draftKey || isPending || !readingReady || restored.current === draftKey) return;
    restored.current = draftKey;
    if (readingId) {
      setAudience(defaultReadingAudience(sourceReading));
      if (defaultReadingAudience(sourceReading) === 'coven' && session?.user.id) {
        try { if (localStorage.getItem('spellful:reading-audience:' + session.user.id) === 'public') setAudience('public'); } catch { /* safe default */ }
      }
    }
    try {
      // Older versions shared one draft across destinations. Never prefill
      // a public post with text written for a members-only forum.
      const saved = sessionStorage.getItem(baseKey);
      const oldForum = saved && JSON.parse(saved)?.destination;
      if (saved && oldForum) {
        const forumKey = baseKey + ':forum:' + oldForum;
        if (!sessionStorage.getItem(forumKey)) sessionStorage.setItem(forumKey, saved);
        sessionStorage.removeItem(baseKey);
      }
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
      setGifUrl(!readingId && !quotedPostId ? commentGifUrl(draft?.gifUrl) : null);
      setGifOpen(false);
      if (draft && !field.current?.value) { if (validReplyPolicy(draft.policy)) setPolicy(draft.policy); setReshareChoice(typeof draft.reshareChoice === 'boolean' ? draft.reshareChoice : null); setIncludeMeanings(draft.includeMeanings === true); attachments.restoreReady(draft.media); setText(draft.text || '');
        if (typeof draft.postLocation === 'string' && draft.postLocation) { setPostLocation(draft.postLocation); setAddingLocation(true); } setAudience(draft.audience === 'public' ? 'public' : draft.audience === 'coven' ? 'coven' : readingId ? defaultReadingAudience(sourceReading) : 'public');
        setTopic(draft.topic ?? null); }
    } catch { /* Editing remains available if storage is disabled. */ }
  }, [draftKey, baseKey, isPending, session?.user.id, readingId, readingReady, sourceReading]);
  function saveDraft() {
    if (draftKey) try { sessionStorage.setItem(draftKey, JSON.stringify({text,gifUrl,postLocation,audience,policy,reshareChoice,destination,topic,includeMeanings,media:attachments.uploads.filter(u=>u.state==='ready').map(u=>({id:u.id,kind:u.kind,name:u.file.name}))})); } catch { /* optional storage */ }
  }
  useEffect(() => { window.addEventListener('pagehide',saveDraft); return () => window.removeEventListener('pagehide',saveDraft); }, [draftKey,text,gifUrl,postLocation,audience,policy,reshareChoice,destination,topic,includeMeanings,attachments.uploads]);
  // Router links can leave the feed without a pagehide (or an explicit close).
  const latestSave = useRef(saveDraft);
  latestSave.current = saveDraft;
  const didPublish = useRef(false);
  useEffect(() => () => {
    if (inline && !didPublish.current) latestSave.current();
  }, [inline]);
  const { submitBody, markSubmitted } = useCommunitySubmission();
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState('');
  const submitLock = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const count = countSparkCharacters(text);
  const privateReport = isOwlReport(text);
  const overLimit = count > SPARK_LIMIT;
  const author = session?.user;
  const member = author as { username?: string; avatarPreset?: string } | undefined;

  useEffect(() => {
    const viewport = window.visualViewport;
    const root = form.current;
    if (!viewport || !root) return;
    const sync = () => root.style.setProperty('--spark-keyboard-offset', Math.round(viewport.offsetTop) + 'px');
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
    };
  }, [readingReady]);

  useEffect(() => {
    const textarea = field.current;
    if (!textarea || globalThis.CSS?.supports?.('field-sizing', 'content')) return;
    const resize = () => {
      textarea.style.height = 'auto';
      textarea.style.height = textarea.scrollHeight + 'px';
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [text, readingReady]);

  if (!readingReady) return <p role="status" className="p-3 text-sm">{readingId ? 'Loading your reading…' : 'Opening post…'}</p>;

  if (!readingDraft && !session && (!readingId || typeof window !== 'undefined')) {
    const redirect = SPARK_COMPOSE + (destination ? '&forum=' + encodeURIComponent(destination) : '') + (quotedPostId ? '&quote=' + quotedPostId : '') + (quotedReplyId ? '&quoteReply=' + quotedReplyId : '') + (readingId ? '&reading=' + readingId : '');
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />;
  }

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!session && readingId) {
      saveDraft();
      if (onSignIn) { onSignIn(); return; }
      navigate('/login?redirect='+encodeURIComponent(SPARK_COMPOSE + '&reading=' + readingId));
      return;
    }
    if ((destination && audience === 'coven') || !session || submitLock.current || !canPublish || overLimit || (destination && !selectedForum)) return;
    submitLock.current = true;
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch('/api/community/posts', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: submitBody({ type: 'spark', categoryId: selectedForum?.id, body: text, gifUrl: gifUrl ?? undefined, postLocation: postLocation.trim() || undefined, audience, replyPolicy:policy, allowReshares, quotedPostId, quotedReplyId, sparkTopic: topic || undefined, sparkReading: reading ?? undefined, mediaIds: attachments.uploads.map(upload => upload.id) }),
      });
      const result = await response.json().catch(() => ({})) as { id?: number; error?: string; privateReport?: boolean; publiclyVisible?: boolean };
      if (response.status === 401 && readingId) {
        saveDraft();
        submitLock.current = false;
        setSubmitting(false);
        if (onSignIn) { onSignIn(); return; }
        navigate('/login?redirect='+encodeURIComponent(SPARK_COMPOSE + '&reading=' + readingId));
        return;
      }
      if (response.ok && result.privateReport) {
        didPublish.current = true;
        markSubmitted();
        try { sessionStorage.removeItem(draftKey); } catch { /* optional storage */ }
        navigate('/community/notifications');
        return;
      }
      if (!response.ok || typeof result.id !== 'number' || !Number.isSafeInteger(result.id) || result.id < 1) throw new Error(result.error ?? 'Couldn’t publish your Post.');
      didPublish.current = true;
      markSubmitted();
      try { sessionStorage.removeItem(draftKey); } catch { /* optional storage */ }
      if (readingId && defaultReadingAudience(sourceReading) === 'coven') try { localStorage.setItem('spellful:reading-audience:' + session.user.id, audience); } catch { /* optional storage */ }
      clearSparkReadingDraft(readingId);
      if (selectedForum) {
        navigate('/community/' + encodeURIComponent(selectedForum.slug), { replace: true });
        return;
      }
      const reach = audience === 'public' && result.publiclyVisible === false ? 'restricted' : audience;
      if (onPublished) onPublished(result.id, reach);
      else navigate(publishedFeed(reach), { replace: true, state: { publishedPost: result.id, audience: reach } });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Couldn’t publish your Post.');
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const closeButton = (<button type="button" className="spark-draft-close" aria-label="Close composer" disabled={submitting}
            onClick={() => { saveDraft(); if (onClose) {onClose(); return;} if (window.history.state?.idx > 0) navigate(-1); else navigate('/', { replace: true }); }}>
            <X aria-hidden="true" className="size-6" />
          </button>);
  const postButton = (<button type="submit" disabled={(!!destination && audience === 'coven') || (!session && !readingDraft) || submitting || !canPublish || overLimit || (!!destination && !selectedForum)}
            aria-busy={submitting}
            aria-label={selectedForum && !submitting && !privateReport ? (error ? 'Retry post to ' : 'Post to ') + selectedForum.name : undefined}
            className="spark-draft-post coven-press gold-action">
            {submitting ? <LoaderCircle size={18} aria-hidden="true" className="spark-post-spinner" /> : <ArrowUp size={18} aria-hidden="true" />}
            <span>{privateReport ? (submitting ? 'Sending…' : 'Send private report') : submitting ? 'Posting…' : error ? 'Retry post' : 'Post'}</span>
          </button>);
  const avatar = author && (<img src={uploadedMediaUrl(profileAvatar(author.image, member?.avatarPreset))} alt="" onError={event => {
              const fallback = profileAvatar(null, member?.avatarPreset);
              if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
            }} />);
  const restrictedProfile = visibility === 'private' || visibility === 'coven';
  const audienceLabel = privateReport ? 'Private report' : destination ? 'Forum' :
    audience === 'coven' ? 'Coven only' : restrictedProfile ? 'Limited by profile' : 'Public feed';
  const AudienceIcon = privateReport || restrictedProfile || selectedForum?.membersOnly ? LockKeyhole :
    audience === 'coven' ? UsersRound : Globe2;
  const destinationLabel = <span className="draft-destination"><AudienceIcon size={14} aria-hidden="true" />{audienceLabel}</span>;
  const extraSettings = <>
          <ConversationSettings audience={audience} policy={policy} allow={allowReshares} onPolicy={setPolicy} onAllow={setReshareChoice} />

          <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
            <span>Topic</span>
            <select className="min-w-0 rounded border border-border bg-background px-2 py-2" value={topic}
              onChange={event => setTopic(event.target.value)} disabled={submitting}>
              <option value="">No topic</option>
              {SPARK_TOPICS.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
  </>;
  const Container = inline ? 'section' : 'main';
  const Heading = inline ? 'h2' : 'h1';
  return (
    <Container aria-label={inline ? 'Compose a post' : undefined} className={'spark-draft' + (inline ? ' feed-draft' : '')}>
      {!inline && <Helmet><title>Post — Spellful</title></Helmet>}
      <form ref={form} onSubmit={publish} className="spark-draft-form">
        {!inline && <header className="spark-draft-header">
          {closeButton}<Heading>{quotedReplyId ? 'Quote reply' : quotedPostId ? 'Quote post' : readingDraft ? 'Share to feed' : 'Post'}</Heading>{postButton}
        </header>}
        <div className="spark-draft-card">
          {inline ? <header className="draft-byline">
            {avatar}<div><div className="draft-identity"><strong>{author?.name || member?.username}</strong>{destinationLabel}</div><Heading>{quotedReplyId ? 'Quote reply' : quotedPostId ? 'Quote post' : 'New post'}</Heading></div>
            {closeButton}
          </header> : author && <div className="spark-draft-author">{avatar}<strong>{author.name}</strong>{destinationLabel}</div>}
          {destination && !selectedForum && <p role="status">{loadingForums ? 'Loading forum…' : 'This forum is unavailable. Your draft is saved when you close.'}</p>}
          {selectedForum && <p className="community-audience">{selectedForum.name} · {selectedForum.membersOnly ? 'Members only' : 'Public forum'}</p>}
          {selectedForum && audience === 'coven' && <p role="status">This draft is Coven only.{' '}
            <button type="button" className="underline" onClick={() => setAudience('public')}>Share with {selectedForum.name}</button>
          </p>}
          {restrictedProfile && audience === 'public' && !privateReport && <p className="text-sm text-muted-foreground">
            {visibility === 'private' ? 'Only you can see posts from your private profile.' : 'Your profile limits posts to your Coven.'}{' '}
            <Link className="text-primary underline" to="/account" onClick={saveDraft}>Review profile visibility</Link>
          </p>}
          <label htmlFor="spark-text" className="sr-only">Your Post</label>
          <textarea ref={field} id="spark-text" value={text} readOnly={submitting}
            onChange={event => setText(event.target.value)} rows={1} placeholder={quotedPostId ? 'Add your comment…' : reading || gifUrl || attachments.uploads.length ? "Add a message (optional)…" : destination ? "Start a conversation…" : "What’s happening?"}
            aria-describedby={inline ? count ? 'inline-spark-count' : undefined : 'spark-count'} aria-invalid={overLimit} />
          {privateReport ? <p className="text-sm text-primary" role="status">Only the Spellful team receives this report.</p>
            : !text && !readingId && !quotedPostId && <p className="text-xs text-muted-foreground">Need a hand? Tag <Link to={OWL_PROFILE} className="text-primary underline">{OWL_NAME} ({OWL_TAG})</Link>.</p>}
          {/^@(?:hexley|spellbot)(?:\s|$)/i.test(text) && !privateReport && <p className="text-xs text-muted-foreground"><Link to="/community/help/faq#hexley-commands" className="text-primary underline">Explore Hexley’s commands</Link> · Try @hexley wisdom</p>}
          {readingId ? reading ? <>
            <p className="text-xs text-muted-foreground">Feed preview · {audience === 'public' ? 'Public' : 'Coven only'}</p>
            {reading.type === 'tarot' && <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={includeMeanings} onChange={event => setIncludeMeanings(event.target.checked)} />
              Include standard card meanings
            </label>}
            <SparkReadingAttachment reading={reading} />
            <p className="text-xs text-muted-foreground">{reading.type === 'natal'
              ? 'Shares the wheel without your birth details.'
              : reading.type === 'synastry' ? 'Shares both sets of chart placements and the relationship type. Names and birth details stay private.'
              : reading.type === 'tarot' ? 'Shares the spread and any selected card meanings. Your question and private notes stay out.'
              : reading.type === 'runes' ? 'Shares the selected runes, positions and meanings.' : reading.type === 'planet' ? 'Shares this planet and sign interpretation.' : reading.type === 'numerology' ? 'Shares the calculated number and its meaning.' : reading.type === 'resource' ? 'Shares only the public library title and link. Your saved entries, notes and progress stay private.' : 'Shares the sign, forecast date, headline, and horoscope paragraph.'}</p>
          </> : <p role="status" className="text-sm">This reading draft is unavailable. Open Post from the completed reading again.</p>
          : quotedPostId ? quoteLoading ? <p role="status">Loading original {quotedReplyId ? 'reply' : 'post'}…</p>
          : originalError || repliesError ? <p role="status" className="text-sm">Couldn’t load the original {quotedReplyId ? 'reply' : 'post'}. <button type="button" className="min-h-11 underline" onClick={() => { reloadOriginal(); reloadReplies(); }}>Retry</button></p>
          : quoteUnavailable ? <p role="status" className="text-sm">{original && (!quotedReplyId || quotedReply) ? 'Quotes and reshares are unavailable for this conversation.' : 'This reply or its conversation is no longer available.'}</p>
          : <OriginalSparkCard spark={original?.audience === 'public' && quotedReply ? {id: original.id, title: '', authorName: quotedReply.authorName, authorUsername: quotedReply.authorUsername, authorOfficial: quotedReply.authorOfficial, replyId: quotedReply.id, replyBody: quotedReply.body, recipient, gifUrl: quotedReply.gifUrl, sparkMedia: quotedReply.sparkMedia ?? null, imageUrl: null} : original?.audience === 'public' && !quotedReplyId ? {
            id: original.id, title: original.title, authorName: original.authorName, authorUsername: original.authorUsername, authorOfficial: original.authorOfficial, imageUrl: original.imageUrl,
            sparkMedia: original.sparkMedia ?? null, sparkReading: original.sparkReading,
          } : null} /> : <>
            <SparkAttachments attachments={attachments} disabled={submitting || !!gifUrl} actions={gifsEnabled && <button
              ref={gifButton} type="button" aria-label={gifUrl ? 'Change GIF' : 'Choose a GIF'} data-selected={!!gifUrl}
              aria-expanded={gifOpen} aria-controls={gifOpen ? gifPickerId : undefined}
              disabled={submitting || attachments.busy || !!attachments.replacement || attachments.uploads.length > 0}
              onClick={() => setGifOpen(open => !open)}>
              <span aria-hidden="true" className="rounded border border-current px-1 text-xs font-semibold">GIF</span>
            </button>} />
            {gifUrl && <div>
              <ReplyGif url={gifUrl} className="post-gif" />
              <button type="button" className="min-h-11 text-sm text-primary" disabled={submitting}
                onClick={() => { setGifUrl(null); field.current?.focus({ preventScroll: true }); }}>Remove GIF</button>
              <p className="text-xs text-muted-foreground">Remove the GIF to add photos or a video. Your message stays.</p>
            </div>}
            {attachments.uploads.length > 0 && gifsEnabled && <p className="text-xs text-muted-foreground">Remove your photos or video to choose a GIF. Your message stays.</p>}
            {gifsEnabled && gifOpen && !attachments.uploads.length && <div onKeyDown={event => {
              if (event.key === 'Escape') { event.stopPropagation(); setGifOpen(false); gifButton.current?.focus(); }
            }}><CommentGifPicker id={gifPickerId} onPick={url => {
              if (submitting || attachments.uploads.length) return;
              const selected = commentGifUrl(url);
              if (!selected) return;
              setGifUrl(selected); setGifOpen(false); field.current?.focus({ preventScroll: true });
            }} /></div>}
          </>}
          {addingLocation ? <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex min-w-0 flex-1 flex-col gap-1">Post location
              <input autoFocus value={postLocation} onChange={event => setPostLocation(event.target.value)}
                placeholder="City or place" maxLength={80} disabled={submitting}
                className="min-h-11 rounded border border-border bg-background px-3" />
            </label>
            <button type="button" className="min-h-11 px-2" disabled={submitting}
              onClick={() => { setPostLocation(''); setAddingLocation(false); }}>Remove</button>
            <p className="w-full text-xs text-muted-foreground">{audience === 'coven' ? 'Only your Coven can see this location.' : selectedForum?.membersOnly ? 'Only community members can see this location.' : 'Anyone who can see this public post can see this location.'}</p>
          </div> : <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm" disabled={submitting}
            onClick={() => setAddingLocation(true)}><MapPin size={16} aria-hidden="true" />Add location</button>}
          {inline ? <div className="draft-toolbar">
            <PostOptionsSheet audience={audience} onChange={setAudience} onDone={() => field.current?.focus({preventScroll:true})}>{extraSettings}</PostOptionsSheet>
            {count > 0 && <small id="inline-spark-count" aria-invalid={overLimit}>{count} / {SPARK_LIMIT}</small>}
            {postButton}
          </div> : <div className="feed-post-options">
          <div className="spark-draft-meta">
            {!destination && <label>
              <span>Audience </span>
              <select aria-label="Audience" value={audience} disabled={submitting} onChange={event => setAudience(event.target.value === 'coven' ? 'coven' : 'public')}>
                <option value="public">Public</option>
                <option value="coven">Coven only</option>
              </select>
            </label>}
            <span id="spark-count" className={overLimit ? 'text-destructive' : undefined}>{count} / {SPARK_LIMIT}{overLimit && ` · ${count - SPARK_LIMIT} character${count - SPARK_LIMIT === 1 ? '' : 's'} over`}</span>
          </div>
          {extraSettings}
          </div>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <p role="status" className="sr-only">{submitting ? privateReport ? 'Sending your private report…' : 'Posting your post…' : ''}</p>
        </div>
      </form>
    </Container>
  );
}
