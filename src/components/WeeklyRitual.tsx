import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Check, MoonStar } from 'lucide-react';
import { weeklyPractice } from '@/lib/weekly-practice';
import { feel } from '@/lib/sensory';
import { syncRitualProgress } from '@/lib/spell-native';
import { GuidedPractice } from './GuidedPractice';
import { CovenConversation } from './CovenConversation';

function Checklist({ practice, viewer }: { practice: ReturnType<typeof weeklyPractice>; viewer?: string }) {
  const key = 'spellful:ritual:' + practice.source + ':' + (viewer ?? 'guest');
  const [done, setDone] = useState(() => {
    try { return Number(localStorage.getItem(key)) & 127; } catch { return 0; }
  });
  const [temporary, setTemporary] = useState(false);
  const count = practice.steps.filter((_, i) => done & (1 << i)).length;
  useEffect(() => {
    syncRitualProgress(count);
  }, [count]);
  function toggle(i: number) {
    const next = done ^ (1 << i);
    setDone(next);
    feel(next === 127 ? 'complete' : 'select');
    try { localStorage.setItem(key, String(next)); }
    catch { setTemporary(true); }
  }
  return <div className="space-y-4">
    <section className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card p-5">
      <div className="flex items-center gap-2 text-sm text-primary"><MoonStar size={18} aria-hidden="true"/>
        Week of {new Date(practice.start).toLocaleDateString(undefined, {month:'long',day:'numeric',timeZone:'UTC'})}
      </div>
      <h2 className="my-2 font-heading text-3xl">{practice.title}</h2>
      <p className="text-sm text-muted-foreground">Try one step a day. Checkmarks stay on this device. Only replies you choose to post appear in the public conversation.</p>
      <a className="inline-flex min-h-11 items-center text-sm text-primary underline" href="#shared-reflections">Jump to the discussion</a>
      <GuidedPractice question={practice.question} />
      <div className="mb-3 flex items-center gap-3">
        <progress aria-label="Weekly practice" className="h-2 flex-1 accent-primary" value={count} max={7} />
        <span className="text-sm text-primary" role="status">{count} of 7</span>
      </div>
      {practice.steps.map((step, i) => {
        const checked = Boolean(done & (1 << i));
        return <button type="button" aria-pressed={checked} onClick={() => toggle(i)} key={step}
          className="flex min-h-12 w-full items-start gap-3 border-t border-border/60 py-3 text-left text-sm leading-relaxed">
          <span className={'flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/50 text-xs ' +
            (checked ? 'bg-primary text-primary-foreground' : 'text-primary')}>
            {checked ? <Check size={15} aria-hidden="true"/> : i + 1}
          </span>{step}
        </button>;
      })}
      {temporary && <p role="alert">Storage is unavailable. Checkmarks last until you leave this page.</p>}
      <Link className="inline-flex min-h-11 items-center text-sm text-primary underline" to="/grimoire">Open my Grimoire</Link>
    </section>
    <div id="shared-reflections" className="scroll-mt-24">
      <CovenConversation key={practice.source} source={practice.source} label="This week’s public discussion" />
    </div>
  </div>;
}

export default function WeeklyRitual({ viewer }: { viewer?: string }) {
  const [practice, setPractice] = useState(() => weeklyPractice(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = weeklyPractice(new Date());
      setPractice(current => current.source === next.source ? current : next);
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);
  return <Checklist key={practice.source + (viewer ?? 'guest')} practice={practice} viewer={viewer} />;
}
