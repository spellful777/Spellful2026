import type { ReactNode } from 'react';
import { BellOff, MoreVertical, Pin, Star } from 'lucide-react';

export function inboxTime(iso: string) {
  const when = new Date(iso);
  if (!Number.isFinite(when.getTime())) return '';
  const minutes = Math.floor((Date.now() - when.getTime()) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return minutes + 'm';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h';
  return when.toLocaleDateString([], minutes < 10080 ? { weekday: 'short' } : { month: 'short', day: 'numeric' });
}

type Props = {
  row: { id: number; unreadCount: number; isMuted?: boolean; isPinned?: boolean; isStarred?: boolean };
  avatar: ReactNode; name: string; preview: string; timestamp: string;
  onOpen: () => void; options?: () => void; expanded?: boolean;
};

export default function InboxRow({ row, avatar, name, preview, timestamp, onOpen, options, expanded }: Props) {
  return (
    <div className="flex min-w-0 items-center border-b border-border/40 pl-4 pr-2 hover:bg-muted/60">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left active:opacity-70"
        data-conversation-id={options ? row.id : undefined} data-group-id={options ? undefined : row.id}
        onClick={onOpen} onContextMenu={options ? event => { event.preventDefault(); options(); } : undefined}>
        <span className="relative shrink-0">{avatar}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-bold">{name}</span>
            {row.isPinned && <Pin aria-label="Pinned" className="size-3 shrink-0 text-muted-foreground" />}
            {row.isStarred && <Star aria-label="Starred" className="size-3 shrink-0 text-primary" />}
            {row.isMuted && <BellOff aria-label="Muted" className="size-3 shrink-0 text-muted-foreground" />}
          </span>
          <span className="mt-0.5 flex min-w-0 items-baseline gap-2 text-[13px] text-muted-foreground">
            <span className="truncate">{preview}</span>
            <time dateTime={timestamp} className="shrink-0 text-xs">{inboxTime(timestamp)}</time>
          </span>
        </span>
        {row.unreadCount > 0 && <span className="size-2.5 shrink-0 rounded-full bg-primary">
          <span className="sr-only">{row.unreadCount} unread</span>
        </span>}
      </button>
      {options ? (
        <button type="button" onClick={options} aria-haspopup="dialog" aria-label="Conversation options"
          aria-expanded={expanded} className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-card">
          <MoreVertical className="size-4" />
        </button>
      ) : <span className="w-10" />}
    </div>
  );
}
