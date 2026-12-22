import { PeerSafety } from '@/components/PeerSafety';
import { useSession } from '@/lib/auth/auth-client';
import { feel } from '@/lib/sensory';
import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ReshareMenu } from './ReshareMenu';
import { Heart, MessageCircle, MoreHorizontal, Bookmark, Share2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ReportModal } from './ReportModal';
import { publicShareUrl, shareContent } from '@/lib/share-studio';
import { sparkReplyPath } from '@/lib/spark-comments';
import type { CommunityReply } from '@/hooks/useCommunityPost';

export function SparkCommentActions({ reply, onReply, onQuote, locked, compact = false, permalink = false, mutating = false, canInteract = true, audience, allowReshares, onUpdate }: {
  reply: Partial<Pick<CommunityReply, 'userId'>> & Pick<CommunityReply, 'id' | 'postId' | 'liked' | 'likedBy' | 'favorited' | 'likeCount' | 'reshared'>;
  onReply: () => void;
  onQuote?: () => void;
  compact?: boolean;
  permalink?: boolean;
  mutating?: boolean;
  locked: boolean;
  canInteract?: boolean;
  audience: string | null; allowReshares?:boolean;
  onUpdate: (updates: Pick<CommunityReply, 'id' | 'postId' | 'liked' | 'likeCount' | 'favorited' | 'reshared'>) => void;
}) {
  const { session } = useSession();
  const options = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [share, setShare] = useState(false);
  const [report, setReport] = useState(false);
  const [status, setStatus] = useState('');
  const [sharedPostId, setSharedPostId] = useState<number | null>(null);
  const quoting = useRef(false);
  const location = useLocation();
  const link = '/login?redirect=' + encodeURIComponent(permalink ? sparkReplyPath(reply.postId, reply.id) : location.pathname + location.search + location.hash);
  async function toggleReshare() {
    if (pending) return;
    setPending(true); setStatus(''); setSharedPostId(null);
    try {
      const response = await fetch('/api/community/replies/' + reply.id + '/reshare', {method: 'POST',
        headers: {'Content-Type':'application/json'}, body: JSON.stringify({reshared: !reply.reshared})});
      if (!response.ok) throw Error();
      const result = await response.json() as { id?: number; reshared: boolean };
      // The returned id belongs to the new feed post, not to this source reply.
      onUpdate({...reply, reshared: result.reshared});
      if (result.reshared && Number.isSafeInteger(result.id) && result.id! > 0) setSharedPostId(result.id!);
      setStatus(result.reshared ? 'Reply reshared to your feed.' : 'Reshare removed from your feed.');
    } catch { setStatus('Couldn’t reshare this reply. Its audience may have changed.'); }
    finally {setPending(false);}
  }
  const url = () => publicShareUrl(new URL(sparkReplyPath(reply.postId, reply.id), window.location.href).href);

  async function change(action: 'liked' | 'favorited') {
    if (pending) return;
    setPending(true);
    setStatus('');
    try {
      const res = await fetch(`/api/community/replies/${reply.id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [action]: !reply[action] }),
      });
      if (!res.ok) throw new Error();
      const result = await res.json();
      if (typeof result[action] !== 'boolean' || (action === 'liked' && !Number.isSafeInteger(result.likeCount))) throw Error();
      if (!reply[action] && result[action] === true) feel(action === 'liked' ? 'like' : 'save');
      onUpdate({ ...reply, ...result });
      if (action === 'favorited' && result.favorited) setStatus('Saved to your Grimoire');
    } catch {
      setStatus('Couldn’t save that change. Try again.');
    } finally {
      setPending(false);
    }
  }

  const actions = <ReshareMenu postId={reply.postId} replyId={reply.id} allowed={allowReshares ?? audience === 'public'} active={!!reply.reshared} busy={pending} signedIn={canInteract} onToggle={toggleReshare}
    onQuote={() => { quoting.current = true; setShare(false); onQuote?.(); }}/>;
  const inDialog = compact || permalink;
  const saveButton = canInteract ? <button type="button" onClick={() => change('favorited')} disabled={pending} aria-pressed={Boolean(reply.favorited)}
      aria-label={reply.favorited ? 'Remove from Grimoire' : 'Save reply to Grimoire'}><Bookmark className={reply.favorited ? 'fill-current' : ''}/>{inDialog && (reply.favorited ? 'Remove from Grimoire' : 'Save to Grimoire')}</button>
    : <Link to={link} aria-label="Sign in to save reply"><Bookmark/>{inDialog && 'Sign in to save reply'}</Link>;
  const moreButton = <button ref={options} type="button" className="reply-share-link" onClick={() => {quoting.current = false; setStatus('');setShare(true);}} aria-label={permalink ? "Share reply or copy link" : "More reply options"}>
    {permalink ? <Share2 size={16}/> : <MoreHorizontal size={18}/>}
  </button>;
  const likeButton = canInteract
    ? <button type="button" onClick={() => change('liked')} disabled={pending || mutating} aria-pressed={reply.liked}
        aria-label={`${reply.liked ? 'Unlike' : 'Like'} · ${reply.likeCount ?? 0} likes`}><Heart />{reply.likeCount || ''}</button>
    : <Link to={link} aria-label="Sign in to like reply"><Heart/>{reply.likeCount || ''}</Link>;
  const replyButton = canInteract
    ? <button type="button" onClick={onReply} disabled={locked} aria-label="Reply">{compact ? 'Reply' : <MessageCircle/>}</button>
    : <Link to={link} aria-label="Sign in to reply">{compact ? 'Reply' : <MessageCircle/>}</Link>;
  return <>
    {permalink ? <div className="-ml-3 flex max-w-64 items-center justify-between text-xs tabular-nums text-muted-foreground
      [&>*]:inline-flex [&>*]:min-h-11 [&>*]:min-w-11 [&>*]:items-center [&>*]:justify-center [&>*]:gap-1
      [&>button:disabled]:opacity-50 [&>*:hover]:text-primary [&_svg]:size-4 [&>[aria-pressed=true]]:text-primary [&>[aria-pressed=true]_svg]:fill-current">
      {replyButton}
      {likeButton}
      {moreButton}
    </div> : <>
      <div className={compact ? 'panel-reply-actions' : 'spark-comment-actions'}>
        {likeButton}
        {replyButton}
        {actions}
        {compact ? moreButton : saveButton}
      </div>
      {!compact && moreButton}
    </>}
    {!!reply.likedBy?.length && <p className="text-xs text-muted-foreground">
      Liked by {reply.likedBy.join(', ')}{reply.likeCount > reply.likedBy.length ? ` and ${reply.likeCount - reply.likedBy.length} others` : ''}
    </p>}
    {!share && status && status !== 'Link copied.' && status !== 'Select and copy the link above.' && <p role="status" className="text-xs">{status} {status === 'Saved to your Grimoire' && <Link className="underline" to="/grimoire?saved=posts">View</Link>}{status === 'Reply reshared to your feed.' && sharedPostId && <Link className="underline" to={'/community/post/' + sharedPostId}>View post</Link>}</p>}
    <Dialog open={share} onOpenChange={setShare}>
      <DialogContent className="max-w-sm" onCloseAutoFocus={event => { if (quoting.current) event.preventDefault(); }}>
        <DialogTitle>Reply options</DialogTitle>
        {inDialog && <div className="panel-more-actions">{actions}{saveButton}</div>}
        <DialogDescription>{audience === 'public'
          ? 'This link opens the original Post at this reply.'
          : 'Only members with access to the original Post can open this reply.'}</DialogDescription>
        <input aria-label="Reply link" readOnly value={share ? url() : ''} onFocus={event => event.target.select()} className="w-full rounded border border-border bg-background p-2" />
        <button type="button" className="min-h-11 rounded border border-border" onClick={async () => {
          try {
            await navigator.clipboard.writeText(url());
            setStatus('Link copied.');
          } catch {
            setStatus('Select and copy the link above.');
          }
        }}>Copy link</button>
        <button type="button" className="min-h-11 rounded border border-border" onClick={async () => {
          try { const result = await shareContent({ title: 'Spellful reply', url: url() }); if (result.method === 'clipboard') setStatus('Link copied.'); }
          catch { setStatus('Select and copy the link above.'); }
        }}>Share externally</button>
        {canInteract && reply.userId && reply.userId !== session?.user.id && <PeerSafety userId={reply.userId} />}
        {canInteract ? <button type="button" className="min-h-11" onClick={() => { setShare(false); setReport(true); }}>Report reply</button>
          : <Link className="inline-flex min-h-11 items-center" to={link}>Sign in to report reply</Link>}
        {status && <p role="status" className="text-xs">{status} {status === 'Saved to your Grimoire' && <Link className="underline" to="/grimoire?saved=posts">View</Link>}{status === 'Reply reshared to your feed.' && sharedPostId && <Link className="underline" to={'/community/post/' + sharedPostId}>View post</Link>}</p>}
      </DialogContent>
    </Dialog>
    {report && <ReportModal returnFocus={options} targetType="reply" targetId={reply.id} onClose={() => setReport(false)} />}
  </>;
}
