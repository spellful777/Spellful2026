import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Flame } from 'lucide-react';
import { localDay } from '@/lib/local-day';
import MoodIcon from './MoodIcon';
import { bridgePrimary } from './ToolBridge';

interface Checkin { mood: string; intention: string; streakCount: number }
interface CheckinState { completed: boolean; checkin: Checkin | null; streak: number; moonPhase: string }

const MOODS = ['grounded', 'curious', 'restless', 'grateful', 'hopeful', 'tender', 'energised', 'reflective', 'playful', 'weary'] as const;
const INTENTIONS = [['clarity', '🔮'], ['healing', '🧿'], ['creativity', '🖌'], ['protection', '🛡'], ['abundance', '💫'], ['love', '🧡'],
  ['release', '🍃'], ['growth', '🌿'], ['peace', '🕊'], ['courage', '🔥']] as const;
const GREETINGS: Record<string, string> = {
  'New Moon': 'A new cycle begins. Set your intentions.',
  'Waxing Crescent': 'The light grows. What are you calling in?',
  'First Quarter': 'Momentum is building. Take action.',
  'Waxing Gibbous': 'Almost full. Tend to what you have planted.',
  'Full Moon': 'The veil is thin. Feel everything.',
  'Waning Gibbous': 'Share your gifts. Give back.',
  'Last Quarter': 'Let go of what no longer serves you.',
  'Waning Crescent': 'Rest. The cycle is almost complete.',
};
const name = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

/** Two even rows of five, or five slim rows of two on the narrowest phones. */
function Moods({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  return <fieldset className="mt-3">
    <legend className="mb-2 text-sm font-medium text-foreground">How are you feeling?</legend>
    <div className="grid grid-cols-2 gap-1.5 min-[380px]:grid-cols-5">{MOODS.map(id => <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)}
      className="flex h-9 min-w-0 items-center justify-center gap-[7px] rounded-[14px] border border-border text-[13px] leading-none text-foreground aria-pressed:border-primary aria-pressed:bg-primary/15 focus-visible:outline focus-visible:outline-primary min-[380px]:h-14 min-[380px]:flex-col min-[380px]:gap-[5px] min-[380px]:text-[clamp(11px,2.8vw,12px)]">
      <MoodIcon mood={id} className="size-5 shrink-0 min-[380px]:size-6" />{name(id)}</button>)}</div>
  </fieldset>;
}

function Choices({ legend, options, value, onPick }: {
  legend: string; options: readonly (readonly [string, string])[]; value: string; onPick: (id: string) => void;
}) {
  return <fieldset className="mt-3">
    <legend className="mb-2 text-sm font-medium text-foreground">{legend}</legend>
    <div className="flex flex-wrap gap-2">{options.map(([id, emoji]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)}
      className="min-h-11 rounded-full border border-border px-3 text-sm text-foreground aria-pressed:border-primary aria-pressed:bg-primary/15 focus-visible:outline focus-visible:outline-primary">
      <span aria-hidden="true">{emoji}</span> {name(id)}</button>)}</div>
  </fieldset>;
}

function Streak({ days }: { days: number }) {
  return days > 0 ? <span className="ml-auto flex shrink-0 items-center gap-1 text-sm text-primary"><Flame size={15} aria-hidden="true" />{days}-day streak</span> : null;
}

/** One small thing to do each day. A mood comes first, and the intention appears once it is chosen. */
export default function DailyCheckIn({ member }: { member: string }) {
  const client = useQueryClient();
  const day = localDay();
  const key = ['checkin', member, day];
  const { data } = useQuery({
    queryKey: key, staleTime: 60_000, retry: 1,
    queryFn: async ({ signal }): Promise<CheckinState> => {
      const response = await fetch('/api/checkin/today?date=' + day, { signal, cache: 'no-store' });
      if (!response.ok) throw Error('Check-in unavailable');
      return response.json();
    },
  });
  const [mood, setMood] = useState('');
  const [intention, setIntention] = useState('');
  const [keep, setKeep] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  async function submit() {
    if (!mood || !intention || state === 'busy') return;
    setState('busy');
    try {
      const response = await fetch('/api/checkin/today', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mood, intention, saveToGrimoire: keep, date: day }) });
      if (!response.ok) throw Error();
      const done = await response.json() as { checkin: Checkin; streak: number };
      client.setQueryData<CheckinState>(key, last => last && { ...last, completed: true, checkin: done.checkin, streak: done.streak });
      setState('idle');
    } catch { setState('failed'); }
  }

  if (!data) return null;
  if (data.completed && data.checkin) return <section aria-label="Daily check-in" className="flex min-h-14 items-center gap-3 rounded-2xl border border-primary/25 bg-card p-3">
    <span role="status" className="min-w-0"><span className="block text-xs text-primary">Checked in today</span>
      <span className="font-heading text-lg leading-tight text-foreground">{name(data.checkin.mood)}, calling in {data.checkin.intention}</span></span>
    <Streak days={data.streak} />
  </section>;
  return <section aria-label="Daily check-in" className="rounded-2xl border border-primary/25 bg-card p-4">
    <div className="flex items-center gap-3"><h2 className="font-heading text-xl text-foreground">Daily check-in</h2><Streak days={data.streak} /></div>
    <p className="text-sm text-muted-foreground">{GREETINGS[data.moonPhase]}</p>
    <Moods value={mood} onPick={setMood} />
    {mood && <><Choices legend="Set your intention" options={INTENTIONS} value={intention} onPick={setIntention} />
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className={bridgePrimary} disabled={!intention || state === 'busy'} onClick={() => void submit()}>{state === 'busy' ? 'Saving…' : 'Check in'}</button>
        <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={keep} onChange={event => setKeep(event.target.checked)} className="size-5 accent-primary" />Save to Grimoire</label>
      </div></>}
    {state === 'failed' && <p role="alert" className="mt-2 text-sm text-foreground">Couldn’t check in. Try again.</p>}
  </section>;
}
