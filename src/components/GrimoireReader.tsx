import { useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { feel, useSensory } from '@/lib/sensory';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { itemLink, itemTitle, ReadingDetail, type LibraryItem } from './GrimoireSaved';

interface ReaderProps {
  item: LibraryItem;
  items: LibraryItem[];
  onTurn: (next: LibraryItem) => void;
  onEdit: () => void;
  onClose: () => void;
}

export function GrimoireReader({ item, items, onTurn, onEdit, onClose }: ReaderProps) {
  const { animations, reduced } = useSensory();
  const [direction, setDirection] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number; time: number } | null>(null);
  // Only include items with in-place detail. Other saved items open their own routes.
  const pages = items.filter((entry) => !itemLink(entry));
  const index = pages.findIndex((entry) => entry.id === item.id && entry.kind === item.kind);
  const pageable = index >= 0 && pages.length > 1;
  const title = itemTitle(item);

  function turn(step: number) {
    const next = pages[index + step];
    if (!pageable || !next) return;
    setDirection(step);
    feel('page');
    if (dialog.current) dialog.current.scrollTop = 0;
    onTurn(next);
  }

  function begin(event: PointerEvent) {
    swipe.current = null;
    if (!pageable || !event.isPrimary || event.pointerType === 'mouse') return;
    if ((event.target as Element).closest('a, button')) return;
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId, time: event.timeStamp };
  }

  function end(event: PointerEvent) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId || event.timeStamp - start.time > 700) return;
    if (window.getSelection()?.toString()) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= 54 && Math.abs(dx) > 1.7 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        ref={dialog}
        className="grim-dialog grim-reader"
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !pageable) return;
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          turn(event.key === 'ArrowLeft' ? -1 : 1);
        }}
      >
        {pageable && (
          <nav aria-label="Grimoire readings" className="grim-turns">
            <button type="button" aria-label="Previous page" aria-disabled={index === 0} onClick={() => turn(-1)}>
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <span aria-hidden="true">{index + 1} / {pages.length}</span>
            <button type="button" aria-label="Next page" aria-disabled={index === pages.length - 1} onClick={() => turn(1)}>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
            <span className="sr-only" role="status" aria-atomic="true">
              Page {index + 1} of {pages.length} in these results. {title}
            </span>
          </nav>
        )}
        <article
          key={item.kind + ':' + item.id}
          className="grim-sheet"
          data-turn={animations && !reduced ? direction : 0}
          onPointerDown={begin}
          onPointerUp={end}
          onPointerCancel={() => { swipe.current = null; }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{new Date(item.savedAt).toLocaleDateString()}</DialogDescription>
          </DialogHeader>
          <ReadingDetail item={item} />
          {item.kind === 'entry' && (
            <Button variant="outline" onClick={onEdit}>Edit entry</Button>
          )}
        </article>
      </DialogContent>
    </Dialog>
  );
}
