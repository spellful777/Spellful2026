import { joinPath } from '@/lib/join-path';
import { useContext, useRef } from 'react';
import { FeedQuoteContext } from '@/lib/feed-composer';
import { Link, useLocation, useNavigate } from 'react-router';
import { Repeat2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SPARK_COMPOSE } from '@/lib/community-navigation';

export function ReshareMenu({ postId, replyId, allowed, active, busy, onToggle, signedIn, onQuote, count, hideZeroCount = false }: {
  postId: number; replyId?: number; allowed: boolean; active: boolean; busy: boolean; signedIn: boolean; onToggle: () => void;
  onQuote?: () => void; count?: number; hideZeroCount?: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const composeQuote = useContext(FeedQuoteContext);
  const quoting = useRef(false);
  const quote = SPARK_COMPOSE + '&quote=' + postId + (replyId ? '&quoteReply=' + replyId : '');
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><button type="button" aria-label={count === undefined ? 'Reshare options' : 'Reshare options, ' + count + ' total'} data-reshared={active || undefined} disabled={busy}><Repeat2 size={18} />{hideZeroCount && count === 0 ? null : count}</button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" onCloseAutoFocus={event => {
      if (!quoting.current) return;
      event.preventDefault();
      quoting.current = false;
      // Finish closing the menu before handing focus to the quote composer.
      onQuote?.();
      if (composeQuote) composeQuote({ post: postId, reply: replyId });
      else navigate(quote);
    }}>
      {!signedIn ? <DropdownMenuItem asChild><Link to={joinPath(location.pathname + location.search + location.hash)}>Join free to reshare</Link></DropdownMenuItem> : <>
        {(!allowed && !active) ? <p className="max-w-52 p-2 text-sm">Quotes and reshares are unavailable for this conversation.</p> : <>
          <DropdownMenuItem onSelect={onToggle}>{active ? 'Undo reshare' : 'Reshare'}</DropdownMenuItem>
          {allowed && <DropdownMenuItem onSelect={() => { quoting.current = true; }}>Quote with a comment</DropdownMenuItem>}
        </>}
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
