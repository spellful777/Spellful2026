import { useEffect, useState } from 'react';
import { getMoonPhase, type MoonPhaseName } from '@/lib/moon-phase-engine';

const cycle: ReadonlyArray<[MoonPhaseName, string]> = [
  ['New Moon', '◯'], ['Waxing Crescent', '◔'], ['First Quarter', '◑'], ['Waxing Gibbous', '◕'],
  ['Full Moon', '●'], ['Waning Gibbous', '◕'], ['Last Quarter', '◑'], ['Waning Crescent', '◔'],
];

export function useHomeMoon() {
  const [moon, setMoon] = useState<{ phaseName: MoonPhaseName; illumination: number } | null>(null);
  useEffect(() => {
    function refresh() {
      const { phase, illumination } = getMoonPhase();
      const percent = Math.round(illumination);
      setMoon(last => last?.phaseName === phase && last.illumination === percent
        ? last : { phaseName: phase, illumination: percent });
    }
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return moon;
}

type Moon = ReturnType<typeof useHomeMoon>;

export function MoonCycleStrip({ moon }: { moon: Moon }) {
  return <span className="flex items-center justify-center gap-1.5 sm:justify-start" aria-hidden="true">
    {cycle.map(([phase, dot]) => <span key={phase} className={phase === moon?.phaseName
      ? 'text-base leading-none text-primary' : 'text-[0.65rem] leading-none text-muted-foreground/40'}>{dot}</span>)}
  </span>;
}
