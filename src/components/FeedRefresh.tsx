import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import { feel, useSensory } from '@/lib/sensory';

export function tabFeedback(event: MouseEvent<HTMLElement>) {
  const tab = event.target instanceof Element && event.target.closest('a');
  if (tab && !tab.hasAttribute('aria-current') && event.button === 0 &&
      !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey) feel('select');
}

// Keep listeners on this timeline only. Claim a drag only if its first motion
// is down at the top edge, before the browser has taken over scrolling.
export default function FeedRefresh({ disabled, onRefresh }: { disabled: boolean; onRefresh: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [pull, setPull] = useState(0);
  const { animations } = useSensory();
  const threshold = 76;
  useEffect(() => {
    const feed = button.current?.parentElement;
    if (!feed || disabled) return;
    let start: { x: number; y: number } | undefined;
    let distance = 0;
    function cancel() {
      start = undefined;
      distance = 0;
      setPull(0);
    }
    function begin(e: TouchEvent) {
      cancel();
      if (window.scrollY > 0 || e.touches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1 ||
          !(e.target instanceof Element) || e.target.closest('button,input,select,textarea,video,[contenteditable],[role="dialog"]')) return;
      for (let node: Element | null = e.target; node && node !== feed; node = node.parentElement) {
        if (node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY)) return;
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    function move(e: TouchEvent) {
      if (!start) return;
      if (!e.cancelable || window.scrollY > 0 || e.touches.length !== 1) return cancel();
      const dy = e.touches[0].clientY - start.y;
      if (dy <= 0 || Math.abs(e.touches[0].clientX - start.x) > dy) return cancel();
      e.preventDefault();
      distance = dy;
      setPull(Math.min(1, dy / threshold));
    }
    function end() {
      const ready = distance >= threshold;
      cancel();
      if (ready) { feel('refresh'); onRefresh(); }
    }
    feed.addEventListener('touchstart', begin, { passive: true });
    feed.addEventListener('touchmove', move, { passive: false });
    feed.addEventListener('touchcancel', cancel);
    feed.addEventListener('touchend', end);
    return () => {
      feed.removeEventListener('touchstart', begin);
      feed.removeEventListener('touchmove', move);
      feed.removeEventListener('touchcancel', cancel);
      feed.removeEventListener('touchend', end);
      cancel();
    };
  }, [disabled, onRefresh]);

  return <button type="button" ref={button} disabled={disabled} onClick={() => { feel('refresh'); onRefresh(); }}
    className={`fixed inset-x-0 top-[calc(env(safe-area-inset-top)+1rem)] z-50 mx-auto w-fit items-center gap-2 rounded-full border bg-card px-4 py-3 text-sm shadow-lg ${pull ? 'flex pointer-events-none' : 'sr-only focus:not-sr-only focus:flex'}`}>
    <RefreshCw size={17} aria-hidden style={animations ? { transform: `rotate(${pull * 180}deg)` } : undefined}/>
    {pull === 1 ? 'Release to refresh' : pull ? 'Pull to refresh' : 'Refresh feed'}
  </button>;
}
