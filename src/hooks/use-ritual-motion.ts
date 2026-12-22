import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { canListenForMotion, createShakeDetector, requestMotionPermission } from '@/lib/ritual-motion';
import { updateSensory, useSensory } from '@/lib/sensory';

function setLight(surface: HTMLElement, x: number, y: number) {
  surface.style.setProperty('--foil-x', Math.max(0, Math.min(100, x)) + '%');
  surface.style.setProperty('--foil-y', Math.max(0, Math.min(100, y)) + '%');
  surface.style.setProperty('--foil-alpha', '0.58');
}

function resetLight(surface: HTMLElement) {
  for (const key of ['--foil-x', '--foil-y', '--foil-alpha']) surface.style.removeProperty(key);
}

export const foilStyle = {
  opacity: 'var(--foil-alpha, 0)',
  transition: 'opacity 200ms',
  background: 'radial-gradient(ellipse 78% 57% at var(--foil-x, 50%) var(--foil-y, 50%), #fffbe9aa, #edbbff61 25%, #78ffe943 47%, #ffdc9854 60%, transparent 80%)',
  mixBlendMode: 'screen',
} as const;

export const foilPointer = {
  onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') return;
    const area = event.currentTarget.getBoundingClientRect();
    setLight(event.currentTarget, 100 * (event.clientX - area.left) / area.width, 100 * (event.clientY - area.top) / area.height);
  },
  onPointerLeave: (event: PointerEvent<HTMLDivElement>) => resetLight(event.currentTarget),
  onPointerCancel: (event: PointerEvent<HTMLDivElement>) => resetLight(event.currentTarget),
};

export function useRitualMotion(ready: boolean, onShake: () => void, showFoil = false) {
  const { motion, animations, reduced } = useSensory();
  const control = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const active = motion && available && allowed && !reduced;
  const reflect = showFoil && animations && !reduced;
  useEffect(() => {
    setAvailable(!!window.DeviceMotionEvent && window.isSecureContext !== false && navigator.maxTouchPoints > 0);
    setAllowed(canListenForMotion());
  }, [motion]);

  async function toggle() {
    setNotice('');
    if (active) {
      updateSensory({ motion: false });
      return;
    }
    setPending(true);
    const result = await requestMotionPermission();
    setPending(false);
    setAllowed(result === 'granted');
    if (result === 'granted') updateSensory({ motion: true });
    else setNotice(result === 'denied' ? 'Motion access was denied. You can still use the button.' : 'Motion is unavailable here. You can still use the button.');
  }

  useEffect(() => {
    const target = ready ? control.current : null;
    const cards = reflect ? surface.current : null;
    if (!active || (!target && !cards)) return;

    let detect = createShakeDetector();
    let frame = 0;
    let gravity: { x: number; y: number; z: number } | undefined;
    let visible = typeof IntersectionObserver === 'undefined';
    const observer = visible ? undefined : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) detect = createShakeDetector();
    });
    observer?.observe((target ?? cards)!);

    const receive = (event: DeviceMotionEvent) => {
      if (!visible || document.hidden) return;
      const { x, y, z } = event.accelerationIncludingGravity ?? {};
      let acceleration = event.acceleration;
      if (x != null && y != null && z != null && Number.isFinite(x + y + z)) {
        if (!gravity) gravity = { x, y, z };
        if (cards && !frame) {
          const left = 50 + (x - gravity.x) * 9;
          const top = 50 - (y - gravity.y) * 9;
          frame = requestAnimationFrame(() => {
            setLight(cards, left, top);
            frame = 0;
          });
        }
        if (target && (!acceleration || acceleration.x == null)) {
          acceleration = { x: x - gravity.x, y: y - gravity.y, z: z - gravity.z };
          gravity = { x: gravity.x * 0.9 + x * 0.1, y: gravity.y * 0.9 + y * 0.1, z: gravity.z * 0.9 + z * 0.1 };
        }
      }
      if (!target || document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return;
      if (detect(acceleration, event.timeStamp)) onShake();
    };
    window.addEventListener('devicemotion', receive, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('devicemotion', receive);
      cancelAnimationFrame(frame);
      if (cards) resetLight(cards);
    };
  }, [active, ready, reflect, onShake]);

  return { control, surface, available: available && !reduced, active, pending, notice, toggle, animate: animations && !reduced };
}
