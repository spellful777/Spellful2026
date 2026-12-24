import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, X } from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { useReplies } from '@/hooks/useCommunityPost';
import { CommunityPostBody } from './CommunityPostBody';
import { ReplyComposer, type ReplyTarget } from './CommunityReplyComposer';
import InlineReplyList from './InlineReplyList';
import { AnswerBox } from './AnswerBox';
import { QuickReactions } from './QuickReactions';
import { LoungeNorms } from './LoungeNorms';
import { CommunityVoices } from './CommunityVoices';
import { ShareCardButton } from './ShareCardButton';
import { MoonPoll } from './MoonPoll';
import { questionChips } from '@/lib/question-chips';
import { joinPath } from '@/lib/join-path';

interface Invitation {
  id: number | null;
  title: string;
  author: string;
  canReply?: boolean;
  audience?: string | null;
  allowReshares?: boolean;
  /** The signed-in member has already replied. */
  answered?: boolean;
  preview?: { id: number; name: string; body: string } | null;
}

export function discussionPath(source: string) {
  return '/community/discuss/' + encodeURIComponent(source);
}

async function getInvitation(source: string, method: 'GET' | 'POST', signal?: AbortSignal): Promise<Invitation | null> {
  const response = await fetch('/api/community/conversation?' + new URLSearchParams({ source }), { method, signal, cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('Unable to open this conversation.');
  return response.json();
}

// Match the calendar day used by the server's daily question rotation.
const communityCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit',
});
const questionDay = () => communityCalendar.format(new Date());

function savedDismissal(key: string) {
  try { return window.localStorage.getItem(key); }
  catch { return null; }
}

export function CovenConversation({ source, label = 'Discuss in Coven', inline = false, answering = false }: {
  source: string; label?: string; inline?: boolean;
  /** Show the guest answer box straight away. */
  answering?: boolean;
}) {
  const { session, isPending } = useSession();
  const viewer = session?.user.id;
  const daily = source === 'daily';
  const dismissible = daily && inline && !answering;
  const dismissalKey = 'spellful:daily-question:dismissed:' + (viewer ? 'user:' + viewer : 'guest');
  const [dismissals, setDismissals] = useState<Record<string, string>>({});
  const [day, setDay] = useState(questionDay);
  const [editing, setEditing] = useState<number | null>(null);
  const [target, setTarget] = useState<ReplyTarget | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const [chip, setChip] = useState<string>();
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: ['coven-conversation', source, viewer ?? 'public', daily ? day : ''],
    enabled: !isPending,
    staleTime: 30000,
    queryFn: ({ signal }) => getInvitation(source, 'GET', signal),
  });
  const dismissed = dismissible && !!data?.id &&
    (dismissals[dismissalKey] === String(data.id) || savedDismissal(dismissalKey) === String(data.id));
  const expanded = !dismissed && !!data?.id && editing === data.id;
  const thread = useReplies(expanded ? editing : null, 'chrono', viewer);

  useEffect(() => {
    if (!daily || editing) return;
    const refresh = () => setDay(questionDay());
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, [daily, editing]);
  useEffect(() => {
    if (expanded) field.current?.focus({ preventScroll: true });
  }, [expanded, target]);

  useEffect(() => {
    const refresh = () => { setTarget(null); void refetch(); };
    window.addEventListener('spellful:peer-safety', refresh);
    return () => window.removeEventListener('spellful:peer-safety', refresh);
  }, [refetch]);

  function dismissQuestion() {
    if (!data?.id) return;
    const postId = String(data.id);
    setDismissals(current => ({ ...current, [dismissalKey]: postId }));
    setEditing(null);
    setTarget(null);
    try { window.localStorage.setItem(dismissalKey, postId); }
    catch { /* The card still closes when browser storage is unavailable. */ }
  }

  async function openNew() {
    setOpening(true);
    setFailed(false);
    try {
      const result = await getInvitation(source, 'POST');
      if (!result?.id) { setFailed(true); await refetch(); return; }
      navigate('/community/post/' + result.id);
    } catch { setFailed(true); }
    finally { setOpening(false); }
  }

  if (dismissed) return null;
  if (isError) return <p className="coven-invitation-status">Couldn’t load the discussion. <button onClick={() => void refetch()}>Retry</button></p>;
  if (data === null) return <p className="coven-invitation-status">This discussion is unavailable. <Link to="/community?view=forums">Browse forums</Link></p>;
  if (!data) return <p className="coven-invitation-status" role="status">Loading discussion…</p>;
  const path = data.id ? '/community/post/' + data.id : discussionPath(source);
  const canReply = !!viewer && data.canReply !== false;
  return <article className="coven-invitation" id={daily && inline ? 'daily-question' : undefined}>
    <div className="coven-invitation-header">
      <div className="coven-invitation-byline"><MessageCircle size={16} aria-hidden="true" />
        <span>{label}</span><span aria-hidden="true">·</span><span>{data.author || 'Member'}</span>
      </div>
      {dismissible && <button type="button" className="coven-invitation-dismiss" aria-label="Dismiss daily question"
        title="Dismiss daily question" onClick={dismissQuestion}><X size={18} aria-hidden="true" /></button>}
    </div>
    <h2>{data.id ? <Link to={path}>{data.title}</Link> : data.title}</h2>
    {!expanded && data.preview && <div className="coven-reply-preview">
      <strong>{data.preview.name || 'Member'}</strong>
      {data.preview.body ? <div className="line-clamp-2"><CommunityPostBody html={data.preview.body} /></div> : <span>Shared a reply</span>}
    </div>}
    {data.id && !daily && !expanded && <QuickReactions postId={data.id} viewer={viewer} />}
    {daily && data.id && !viewer && (answering || inline) && <AnswerBox key={data.id} postId={data.id} question={data.title} />}
    {daily && data.answered && !expanded && <p className="mb-2 text-sm text-primary">✓ You’ve answered this one. See what everyone else said.</p>}
    {daily && data.id && canReply && !data.answered && !expanded && <div role="group" aria-label="Quick answers" className="mb-2 flex flex-wrap gap-2">{questionChips(data.title).map(text =>
      <button key={text} type="button" className="min-h-11 rounded-full border border-primary/40 px-4 text-sm text-foreground" onClick={() => { setChip(text); setEditing(data.id); }}>{text}</button>)}</div>}
    {expanded ? <section className="explore-replies" aria-label="Daily question replies">
      <InlineReplyList thread={thread} post={{ audience: data.audience ?? null, allowReshares: data.allowReshares ?? false, canReply: data.canReply }}
        viewer={viewer} onReply={canReply ? setTarget : undefined} onQuote={() => { setEditing(null); setTarget(null); }}/>
      {canReply && data.id && <ReplyComposer key={chip ?? ''} initialReaction={chip} postId={data.id} replyTo={target} fieldRef={field}
        onClear={() => setTarget(null)} onClose={() => { setEditing(null); setTarget(null); }}
        isLocked={false} canFollowUp={false} sparkAuthor={data.author}
        onSubmitted={id => { setTarget(null); thread.showReply(id); void refetch(); }}/>}
    </section> : <div className="coven-invitation-actions">
      {inline && data.id && canReply
        ? <button onClick={() => { setChip(undefined); setEditing(data.id); }}>{daily && data.answered ? 'Add another reply' : 'Reply'}</button>
        : data.id ? <Link to={path}>{viewer ? 'Join the discussion' : 'Read discussion'}</Link>
        : viewer ? <button disabled={opening} onClick={() => void openNew()}>{opening ? 'Opening…' : 'Join the discussion'}</button>
        : <Link to={joinPath(path)}>Join free to discuss</Link>}
      {inline && data.id && canReply && <Link to={path}>View thread</Link>}
    </div>}
    {daily && data.id && <ShareCardButton card={{ kind: 'question', question: data.title }} label="Share this question" />}
    {failed && <p role="alert">Couldn’t open the discussion. Try again.</p>}
  </article>;
}

export default function DiscussionPage() {
  const { source = '' } = useParams();
  return <main className="mx-auto max-w-2xl space-y-3 px-4 py-6"><Link to="/community" className="text-sm text-primary">Coven</Link>
    <CovenConversation key={source} source={source} label={source === 'daily' ? 'Daily question' : undefined} inline={source === 'daily'} answering />
    {source === 'daily' && <><MoonPoll /><CommunityVoices /><LoungeNorms /></>}</main>;
}
