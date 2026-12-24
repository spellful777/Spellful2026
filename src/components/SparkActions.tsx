import { joinPath } from '@/lib/join-path';
import { sharePostImage } from '@/lib/share-post-image';
import { PeerSafety } from '@/components/PeerSafety';
import { useSession } from '@/lib/auth/auth-client';
import type { ReactionPicker } from './PostReactions';
import { DeletePostDialog } from './DeletePostDialog';
import { interests, peoplePath } from '@/lib/people-discovery';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bookmark, Heart, MessageCircle, MoreHorizontal, Send, Share } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Link, useLocation } from 'react-router';
import { ReportModal } from './ReportModal';
import SparkHeartButton from '@/components/SparkHeartButton';
import { useSparkFavorite } from '@/components/SparkFavoriteButton';
import { ReshareMenu } from './ReshareMenu';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { isShareCancellation, publicShareUrl, shareContent } from '@/lib/share-studio';

type SparkActionData = {
  userId?: string;
  sparkTopic?: string | null;
  sparkReading?: import('@/lib/spark-reading').SparkReading | null;
  type?: string;
  id: number; allowReshares?:boolean; audience?: string | null; reshareOf?: number | null; originalSparkId?: number | null; originalReplyId?: number | null; replyReshare?: boolean; originalSpark?: { id: number } | null;
  likeCount: number; replyCount: number; liked: boolean; bookmarked: boolean;
  reshared?: boolean; reshareCount?: number;
};
export function SparkActions({ post, canInteract = true, onReply, onFavorite, onSave, picker, thread, unified = false, onReshare }: {
  post: SparkActionData;
  picker?: ReactionPicker;
  unified?: boolean;
  onReshare?: (result: { reshared: boolean; reshareCount: number }) => void;
  onReply?: () => void;
  thread?: { locked: boolean; onReply: () => void; onShare: () => void; bookmark?: ReactNode };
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
      <DialogTitle>Join free to {prompt}.</DialogTitle>
      <DialogDescription>It takes an email and a code. You’ll come right back here.</DialogDescription>
      <div className="social-prompt-actions">
        <Link className="social-primary" to={joinPath(returnTo)}>Join free</Link>
        <Link className="inline-flex min-h-11 items-center text-sm text-primary" to={'/login?redirect=' + encodeURIComponent(returnTo)}>Sign in</Link>
        <button type="button" className="follow-capsule" onClick={() => setPrompt('')}>Keep browsing</button>
      </div>
    </DialogContent>
  </Dialog>;
  const destination = '/community/post/' + post.id;
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [shared, setShared] = useState(false);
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
      onReshare?.({ reshared: result.reshared, reshareCount: result.reshareCount });
    } catch { setError('Couldn’t update your reshare. Try again.'); }
    finally { setWorking(false); }
  }
  const menu = <ReshareMenu postId={original} replyId={sourceReply} allowed={shareable} active={reshare.active}
    busy={working} signedIn={canInteract} onToggle={toggleReshare} count={thread || unified ? reshare.count : undefined} hideZeroCount />;
  const heart = canInteract
    ? <SparkHeartButton picker={picker} regularLike postId={post.id} liked={post.liked} likeCount={post.likeCount ?? 0} onChanged={onFavorite} />
    : <button type="button" aria-label={'Like, ' + (post.likeCount ?? 0) + ' total'} onClick={() => setPrompt('like this post')}>
      <Heart size={18}/> {post.likeCount || ''}
    </button>;
  const bookmark = thread?.bookmark ?? (
    <button className="save-to-grimoire" type="button" aria-label={saved ? 'Remove from Grimoire' : 'Save post to Grimoire'} aria-pressed={saved}
      disabled={pending} onClick={() => canInteract ? void toggle() : setPrompt('save this post')}>
      <Bookmark size={18} className={saved ? 'fill-current' : ''}/>
    </button>
  );
  return <>
    {signInPrompt}
    {unified ? <div role="group" aria-label="Post actions" className="unified-post-actions">
      {thread ? <button type="button" aria-label={'Reply, ' + (post.replyCount ?? 0) + ' total'} disabled={thread.locked} onClick={thread.onReply}>
        <MessageCircle size={18} /> {post.replyCount || ''}
      </button> : <button type="button" aria-label={'Comments, ' + (post.replyCount ?? 0) + ' total'} onClick={onReply}><MessageCircle size={18} /> {post.replyCount || ''}</button>}
      {(shareable || reshare.active) ? menu : <span aria-hidden="true" />}
      {heart}
      {thread ? <button type="button" aria-label="Share post" onClick={thread.onShare}><Share size={18}/></button>
        : <button type="button" aria-label="Share post" onClick={async () => {
          try {
            const result = await shareContent({ title: 'Spellful post', url: publicShareUrl(new URL(destination, window.location.href).href) });
            if (result.method === 'cancelled') return;
            if (result.method === 'clipboard') setShared(true);
            if (canInteract) void fetch(destination.replace('/community/post/', '/api/community/posts/') + '/share', {
              method: 'POST', credentials: 'include',
            }).catch(() => {});
          }
          catch { setError('Couldn’t share. Use the post menu to copy the link.'); }
        }}><Share size={18}/></button>}
      {bookmark}
    </div> : thread ? <div role="group" aria-label="Post actions" className="post-actions border-y border-border px-4">
      <button type="button" aria-label={'Reply, ' + (post.replyCount ?? 0) + ' total'} disabled={thread.locked} onClick={thread.onReply}>
        <MessageCircle size={18}/> {post.replyCount}
      </button>
      {(shareable || reshare.active) && menu}
      {heart}
      {bookmark}
      <button type="button" aria-label="Share post" onClick={thread.onShare}><Share size={18}/></button>
    </div> : <div className="spark-actions">
      {heart}
      {onReply ? <button type="button" aria-label="Reply" onClick={onReply}><MessageCircle size={18}/> {post.replyCount || ''}</button>
        : <Link to={destination} aria-label={`Comments, ${post.replyCount ?? 0} total`}><MessageCircle size={18}/> {post.replyCount || ''}</Link>}
      {menu}
      {canInteract ? <Link aria-label="Send in a message" to={'/messages?sharePost=' + post.id}><Send size={18}/></Link>
        : <button type="button" aria-label="Send in a message" onClick={() => setPrompt('send this post')}><Send size={18}/></button>}
      {bookmark}
    </div>}
    {shared && <p role="status" className="text-xs">Link copied</p>}
    {saved && savedNotice && <p role="status" className="text-sm">Saved to your Grimoire · <Link className="underline" to="/grimoire?saved=posts">View</Link></p>}
    {(failed || error) && <p role="status" className="text-sm">{error || 'Couldn’t update your Grimoire. Try again.'}</p>}
  </>;
}

export function SparkPostMenu({ post, canInteract, cardAuthor, threadMenu, deletion, onReact }: {
  post: Pick<SparkActionData, 'id' | 'userId' | 'audience' | 'sparkReading' | 'sparkTopic'>;
  canInteract: boolean;
  cardAuthor?: string;
  onReact?: () => void;
  threadMenu?: ReactNode;
  deletion?: { id: number; onDeleted: () => void };
}) {
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const { session } = useSession();
  const [safe, setSafe] = useState(false);
  const afterMenu = useRef<'share' | 'delete' | 'react' | 'report' | 'safety' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const destination = '/community/post/' + post.id;
  const [shareOpen, setShareOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [sharingImage, setSharingImage] = useState(false);
  const shareUrl = shareOpen ? publicShareUrl(new URL('/community/post/' + post.id, window.location.href).href) : '';
  const [report, setReport] = useState(false);
  const peopleTopic = post.audience === 'public' && post.sparkReading && interests.find(topic => topic.toLowerCase() === post.sparkTopic?.replaceAll('-', ' ').toLowerCase());
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><button ref={menuTrigger} type="button" aria-label={threadMenu !== undefined ? 'Conversation options' : (cardAuthor ? 'More actions for ' + cardAuthor + '’s Post' : 'More actions for this post')}
        className={threadMenu !== undefined ? 'spark-thread-more' : 'spark-card-menu-trigger'}><MoreHorizontal size={20}/></button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={event => {
        const next = afterMenu.current;
        afterMenu.current = null;
        if (!next) return;
        event.preventDefault();
        if (next === 'report') setReport(true);
        else if (next === 'safety') setSafe(true);
        else if (next === 'react') onReact?.();
        else if (next === 'share') setShareOpen(true);
        else setConfirmDelete(true);
      }}>
        {peopleTopic && <DropdownMenuItem asChild><Link to={peoplePath(peopleTopic)}>Find people into {peopleTopic}</Link></DropdownMenuItem>}
        {threadMenu === undefined && <>
          <DropdownMenuItem asChild><Link to={destination}>View Post</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to={canInteract ? '/messages?sharePost=' + post.id : '/login?redirect=' + encodeURIComponent('/messages?sharePost=' + post.id)}>Send in a message</Link></DropdownMenuItem>
        </>}
        {onReact && <DropdownMenuItem onSelect={() => { afterMenu.current = 'react'; }}>Magical reactions</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => { afterMenu.current = 'share'; }}>Share post or copy link</DropdownMenuItem>
        {threadMenu}
        {deletion && <DropdownMenuItem className="min-h-11 text-destructive" onSelect={() => { afterMenu.current = 'delete'; }}>
          Delete post
        </DropdownMenuItem>}
        {canInteract && !deletion && (threadMenu === undefined || session?.user.id !== post.userId) && <DropdownMenuItem onSelect={() => { afterMenu.current = 'report'; }}>Report post</DropdownMenuItem>}
        {canInteract && post.userId && session?.user.id !== post.userId &&
          <DropdownMenuItem onSelect={() => { afterMenu.current = 'safety'; }}>Hide or block member</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    {canInteract && post.userId && session?.user.id !== post.userId &&
      <PeerSafety userId={post.userId} open={safe} onOpenChange={next => { setSafe(next); if (!next) menuTrigger.current?.focus(); }}/>}
    {report && <ReportModal returnFocus={menuTrigger} targetType="post" targetId={post.id} onClose={() => setReport(false)} />}
    {confirmDelete && deletion && <DeletePostDialog postId={deletion.id}
      onCancel={() => { setConfirmDelete(false); menuTrigger.current?.focus(); }}
      onDeleted={deletion.onDeleted} />}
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
        {post.audience === 'public' && (
          <button type="button" className="min-h-11" disabled={sharingImage} onClick={async () => {
            setSharingImage(true);
            setCopyStatus('');
            try { setCopyStatus(await sharePostImage(post.id)); }
            catch (error) {
              if (!isShareCancellation(error)) {
                setCopyStatus('Could not create a public image for this post.');
              }
            } finally { setSharingImage(false); }
          }}>{sharingImage ? 'Preparing image…' : 'Share an image for Instagram'}</button>
        )}
        {copyStatus && <p role="status">{copyStatus}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
