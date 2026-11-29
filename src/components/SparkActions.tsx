import { interests, peoplePath } from '@/lib/people-discovery';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bookmark, Heart, MessageCircle, MoreHorizontal, Send } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Link, useLocation } from 'react-router';
import { ReportModal } from './ReportModal';
import SparkHeartButton from '@/components/SparkHeartButton';
import { useSparkFavorite } from '@/components/SparkFavoriteButton';
import { ReshareMenu } from './ReshareMenu';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { publicShareUrl, shareContent } from '@/lib/share-studio';

type SparkActionData = {
  sparkTopic?: string | null;
  sparkReading?: import('@/lib/spark-reading').SparkReading | null;
  type?: string;
  id: number; allowReshares?:boolean; audience?: string | null; reshareOf?: number | null; originalSparkId?: number | null; originalReplyId?: number | null; replyReshare?: boolean; originalSpark?: { id: number } | null;
  likeCount: number; replyCount: number; liked: boolean; bookmarked: boolean;
  reshared?: boolean; reshareCount?: number;
};
export function SparkActions({ post, canInteract = true, onReply, onFavorite, onSave, thread, cardAuthor, compact = false }: {
  post: SparkActionData;
  onReply?: () => void;
  cardAuthor?: string;
  compact?: boolean;
  thread?: { locked: boolean; onReply: () => void; onShare: () => void; menu: ReactNode };
  canInteract?: boolean;
  onFavorite?: (reaction: { liked: boolean; likeCount: number }) => void;
  onSave?: (saved: boolean) => void;
}) {
  const [reshare, setReshare] = useState({ active: !!post.reshared, count: post.reshareCount ?? 0 });
  const location = useLocation();
  const [prompt, setPrompt] = useState('');
  const returnTo = location.pathname + location.search + location.hash;
  const signInPrompt = <Dialog open={!!prompt} onOpenChange={open => { if (!open) setPrompt(''); }}>
    <DialogContent className="social-prompt">
      <DialogTitle>Sign in to {prompt}.</DialogTitle>
      <DialogDescription>You can keep reading this conversation as a guest.</DialogDescription>
      <div className="social-prompt-actions">
        <Link className="social-primary" to={'/login?redirect=' + encodeURIComponent(returnTo)}>Sign in</Link>
        <button type="button" className="follow-capsule" onClick={() => setPrompt('')}>Keep browsing</button>
      </div>
    </DialogContent>
  </Dialog>;
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const shareAfterMenu = useRef(false);
  const destination = '/community/post/' + post.id;
  const [sharingImage, setSharingImage] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const shareUrl = shareOpen ? publicShareUrl(new URL('/community/post/' + post.id, window.location.href).href) : '';
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(false);
  const original = post.reshareOf ?? (post.replyReshare ? post.originalSparkId : null) ?? post.id;
  const sourceReply = post.replyReshare ? post.originalReplyId ?? undefined : undefined;
  const shareable = post.type !== 'discussion' && post.type !== 'question' && (post.allowReshares ?? post.audience === 'public') && (!post.originalSparkId || Boolean((post.replyReshare || post.reshareOf) && post.originalSpark));
  const [savedNotice, setSavedNotice] = useState(false);
  const { saved, pending, failed, toggle } = useSparkFavorite(post.id, post.bookmarked, value => { setSavedNotice(value); onSave?.(value); });
  useEffect(() => { setReshare({ active: !!post.reshared, count: post.reshareCount ?? 0 }); }, [post.id, post.reshared, post.reshareCount]);
  async function toggleReshare() {
    if (working) return;
    setWorking(true);
    setError('');
    try {
      const response = await fetch('/api/community/' + (sourceReply ? 'replies/' + sourceReply : 'posts/' + original) + '/reshare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reshared: !reshare.active }),
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      setReshare({ active: result.reshared, count: result.reshareCount });
    } catch { setError('Couldn’t update your reshare. Try again.'); }
    finally { setWorking(false); }
  }
  const peopleTopic = post.audience === 'public' && post.sparkReading && interests.find(topic => topic.toLowerCase() === post.sparkTopic?.replaceAll('-', ' ').toLowerCase());
  const menu = <ReshareMenu postId={original} replyId={sourceReply} allowed={shareable} active={reshare.active}
    busy={working} signedIn={canInteract} onToggle={toggleReshare} />;
  return <>
    {signInPrompt}
    <DropdownMenu>
      <DropdownMenuTrigger asChild><button ref={menuTrigger} type="button" aria-label={thread ? 'Conversation options' : (cardAuthor ? 'More actions for ' + cardAuthor + '’s Post' : 'More actions for this post')}
        className={thread ? 'spark-thread-more' : 'spark-card-menu-trigger'}><MoreHorizontal size={20}/></button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={event => {
        if (shareAfterMenu.current) { event.preventDefault(); shareAfterMenu.current = false; setShareOpen(true); }
      }}>
        {peopleTopic && <DropdownMenuItem asChild><Link to={peoplePath(peopleTopic)}>Find people into {peopleTopic}</Link></DropdownMenuItem>}
        {!thread && <DropdownMenuItem asChild><Link to={destination}>View Post</Link></DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => { shareAfterMenu.current = true; }}>Share post or copy link</DropdownMenuItem>
        {thread ? thread.menu : canInteract && <DropdownMenuItem onSelect={() => setReport(true)}>Report post</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    {report && <ReportModal targetType="post" targetId={post.id} onClose={() => setReport(false)} />}
    <div className={thread ? 'spark-comment-actions' : 'spark-actions'}>
      {canInteract ? <SparkHeartButton regularLike postId={post.id} liked={post.liked} likeCount={post.likeCount ?? 0} onChanged={onFavorite} />
        : <button type="button" aria-label={'Like, ' + (post.likeCount ?? 0) + ' total'} onClick={() => setPrompt('like this post')}><Heart size={18}/> {post.likeCount || ''}</button>}
      {(onReply || (canInteract && thread)) ? <button type="button" aria-label="Reply" disabled={thread?.locked} onClick={thread?.onReply ?? onReply}><MessageCircle size={18}/> {post.replyCount || ''}</button>
        : <Link to={destination} aria-label={`Comments, ${post.replyCount ?? 0} total`}><MessageCircle size={18}/> {post.replyCount || ''}</Link>}
      {menu}
      {canInteract ? <Link aria-label="Send in a message" to={'/messages?sharePost=' + post.id}><Send size={18}/></Link>
        : <button type="button" aria-label="Send in a message" onClick={() => setPrompt('send this post')}><Send size={18}/></button>}
      <button className="save-to-grimoire" type="button" aria-label={saved ? 'Remove from Grimoire' : 'Save post to Grimoire'} aria-pressed={saved}
        disabled={pending} onClick={() => canInteract ? void toggle() : setPrompt('save this post')}>
        <Bookmark size={18} className={saved ? 'fill-current' : ''}/>
      </button>
    </div>
    {saved && savedNotice && <p role="status" className="text-sm">Saved to your Grimoire · <Link className="underline" to="/grimoire?saved=posts">View</Link></p>}
    {(failed || error) && <p role="status" className="text-sm">{error || 'Couldn’t update your Grimoire. Try again.'}</p>}
    <Dialog open={shareOpen} onOpenChange={open => { setShareOpen(open); setCopyStatus(''); }}>
      <DialogContent className="max-w-sm" onCloseAutoFocus={event => {event.preventDefault(); menuTrigger.current?.focus();}}>
        <DialogTitle>Share post</DialogTitle>
        <DialogDescription>{post.audience === 'public' ? 'Share a link to this post.' : 'Only people with access can open this post.'}</DialogDescription>
        <input readOnly aria-label="Post link" value={shareUrl} onFocus={event => event.target.select()} />
        <button type="button" className="min-h-11" onClick={async () => {
          try { await navigator.clipboard.writeText(shareUrl); setCopyStatus('Link copied.'); }
          catch { setCopyStatus('Select and copy the link above.'); }
        }}>Copy link</button>
        <button type="button" className="min-h-11" onClick={async () => {
          try { const result = await shareContent({ title: 'Spellful post', url: shareUrl }); if (result.method === 'clipboard') setCopyStatus('Link copied.'); }
          catch { setCopyStatus('Select and copy the link above.'); }
        }}>Share externally</button>
        {post.audience === 'public' && <>
          <a className="min-h-11" href={'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(shareUrl)} target="_blank" rel="noopener noreferrer">Share on Facebook</a>
          <a className="min-h-11" href={'https://x.com/intent/tweet?url=' + encodeURIComponent(shareUrl)} target="_blank" rel="noopener noreferrer">Share on X</a>
          <button type="button" className="min-h-11" disabled={sharingImage} onClick={async () => {
            setSharingImage(true);
            try {
              const { sharePostImage } = await import('@/lib/share-post-image');
              setCopyStatus(await sharePostImage(post.id));
            } catch (err) {
              if (!(err instanceof Error && /abort|cancel/i.test(err.name + err.message))) setCopyStatus('Couldn’t prepare the image. Try again.');
            } finally { setSharingImage(false); }
          }}>{sharingImage ? 'Preparing image…' : 'Instagram image'}</button>
        </>}
        {copyStatus && <p role="status">{copyStatus}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
