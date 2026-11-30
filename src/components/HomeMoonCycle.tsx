import { useEffect, useState } from 'react';
import { getMoonPhase, moonGlyph, type MoonPhaseName } from '@/lib/moon-phase-engine';
import { home } from 'virtual:content';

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

export function HomeMoonSummary({ moon }: { moon: Moon }) {
  return <span className="flex min-w-0 flex-1 items-center gap-3 text-left">
    <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/[0.12] text-4xl">
      {moonGlyph(moon?.phaseName)}
    </span>
    <span className="min-w-0">
      <span className="mb-0.5 block font-sans text-[0.65rem] uppercase tracking-[0.18em] text-primary">{home.moonBar.label}</span>
      <span className="block font-heading text-[1.2rem] font-normal leading-tight text-foreground">{moon?.phaseName ?? 'Calculating phase…'}</span>
      {moon && <span className="mt-0.5 block font-sans text-xs text-accent">{moon.illumination}% illuminated</span>}
      <span className="mt-1 block font-sans text-xs italic text-muted-foreground">The moon illuminates your path.</span>
    </span>
  </span>;
}
