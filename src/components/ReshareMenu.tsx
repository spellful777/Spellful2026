import { Link, useLocation } from 'react-router';
import { Repeat2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SPARK_COMPOSE } from '@/lib/community-navigation';

export function ReshareMenu({ postId, replyId, allowed, active, busy, onToggle, signedIn }: {
  postId: number; replyId?: number; allowed: boolean; active: boolean; busy: boolean; signedIn: boolean; onToggle: () => void;
}) {
  const location = useLocation();
  const quote = SPARK_COMPOSE + '&quote=' + postId + (replyId ? '&quoteReply=' + replyId : '');
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><button type="button" aria-label="Reshare options" disabled={busy}><Repeat2 size={18} /></button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {!signedIn ? <DropdownMenuItem asChild><Link to={'/login?redirect=' + encodeURIComponent(location.pathname + location.search + location.hash)}>Sign in to reshare</Link></DropdownMenuItem> : <>
        {(!allowed && !active) ? <p className="max-w-52 p-2 text-sm">Only an original public post or public reply can be reshared.</p> : <>
          <DropdownMenuItem onSelect={onToggle}>{active ? 'Undo reshare' : 'Reshare'}</DropdownMenuItem>
          {allowed && <DropdownMenuItem asChild><Link to={quote}>Quote with a comment</Link></DropdownMenuItem>}
        </>}
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
