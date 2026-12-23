import { useEffect, useRef, useState, type PointerEvent, type MouseEvent } from 'react';
import { Heart } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { feel } from '@/lib/sensory';

export type ReactionPicker = {
  open: boolean;
  close: () => void;
  reply?: (symbol: string) => void;
};

export function usePostReactions(enabled: boolean) {
  const [open, setOpen] = useState(false);
  const hold = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);
  const suppress = useRef(false);
  function cancel() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }
  useEffect(() => cancel, [enabled]);
  function show() { setOpen(true); feel('select'); }
  function begin(e: PointerEvent<HTMLElement>) {
    cancel();
    suppress.current = false;
    if (!e.isPrimary || e.button !== 0 || !(e.target instanceof Element) || !e.currentTarget.contains(e.target) ||
        e.target.closest('button,a:not(.spark-text):not(.unified-post-text):not([data-post-photo]),input,select,textarea,video,[role="button"],[contenteditable],.feed-thread-reply')) return;
    hold.current = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: window.setTimeout(() => {
      hold.current = null;
      if (document.hidden || window.getSelection()?.toString()) return;
      suppress.current = true;
      show();
    }, 450) };
  }
  const events = enabled ? {
    onPointerDown: begin,
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const start = hold.current;
      if (start && (e.pointerId !== start.id || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10)) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e: MouseEvent<HTMLElement>) {
      if (hold.current || suppress.current) e.preventDefault();
    },
    onClickCapture(e: MouseEvent<HTMLElement>) {
      // Portalled dialogs bubble through React too. Only consume the release on the card.
      if (suppress.current && e.detail && e.currentTarget.contains(e.target as Node)) {
        suppress.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
  } : {};
  return { events, open, show: enabled ? show : undefined, close: () => setOpen(false) };
}

export function PostReactions({ picker, liked, pending, toggle }: {
  picker: ReactionPicker; liked: boolean; pending: boolean; toggle: () => void;
}) {
  const symbol = useRef('');
  return <Dialog open={picker.open} onOpenChange={open => { if (!open) picker.close(); }}>
    <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl border-primary/30 p-5"
      onCloseAutoFocus={event => {
        if (!symbol.current) return;
        event.preventDefault();
        picker.reply?.(symbol.current);
        symbol.current = '';
      }}>
      <DialogTitle className="font-heading">Magical reactions</DialogTitle>
      <button type="button" disabled={pending} aria-pressed={liked}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary/10 text-primary"
        onClick={() => { picker.close(); toggle(); }}>
        <Heart aria-hidden size={19} className={liked ? 'fill-current' : ''}/>{liked ? 'Remove like' : 'Like post'}
      </button>
      <DialogDescription>{picker.reply ? 'Choose a symbol to add to a reply. You can edit it before sending.' : 'Replies are unavailable for this post.'}</DialogDescription>
      {picker.reply && <div className="grid grid-cols-3 gap-2">
        {['🌙', '✨', '🕯️'].map((icon, index) => <button type="button" key={icon}
          className="grid min-h-16 place-items-center rounded-xl border border-primary/20 p-2 text-xs hover:bg-primary/10"
          onClick={() => { symbol.current = icon; picker.close(); }}>
          <span className="text-2xl" aria-hidden>{icon}</span>{['Moon', 'Sparkles', 'Candle'][index]}
        </button>)}
      </div>}
    </DialogContent>
  </Dialog>;
}
