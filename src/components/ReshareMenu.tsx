import { useContext } from 'react';
import { FeedQuoteContext } from '@/lib/feed-composer';
import { Link, useLocation } from 'react-router';
import { Repeat2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SPARK_COMPOSE } from '@/lib/community-navigation';

export function ReshareMenu({ postId, replyId, allowed, active, busy, onToggle, signedIn }: {
  postId: number; replyId?: number; allowed: boolean; active: boolean; busy: boolean; signedIn: boolean; onToggle: () => void;
}) {
  const location = useLocation();
  const composeQuote = useContext(FeedQuoteContext);
  const quote = SPARK_COMPOSE + '&quote=' + postId + (replyId ? '&quoteReply=' + replyId : '');
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><button type="button" aria-label="Reshare options" disabled={busy}><Repeat2 size={18} /></button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {!signedIn ? <DropdownMenuItem asChild><Link to={'/login?redirect=' + encodeURIComponent(location.pathname + location.search + location.hash)}>Sign in to reshare</Link></DropdownMenuItem> : <>
        {(!allowed && !active) ? <p className="max-w-52 p-2 text-sm">Quotes and reshares are unavailable for this conversation.</p> : <>
          <DropdownMenuItem onSelect={onToggle}>{active ? 'Undo reshare' : 'Reshare'}</DropdownMenuItem>
          {allowed && (composeQuote
            ? <DropdownMenuItem onSelect={() => composeQuote({ post: postId, reply: replyId })}>Quote with a comment</DropdownMenuItem>
            : <DropdownMenuItem asChild><Link to={quote}>Quote with a comment</Link></DropdownMenuItem>)}
        </>}
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
