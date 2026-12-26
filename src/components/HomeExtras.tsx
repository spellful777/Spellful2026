import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { AstroEvent } from '@/lib/astro-feed';
import type { DailyData } from '@/lib/daily-dashboard-data';
import { bridgeSecondary } from './ToolBridge';

/** Chosen from the member’s own calendar day, so it loads after the page does. */
export function TodaysPractice() {
  const [today, setToday] = useState<DailyData>();
  useEffect(() => {
    let live = true;
    import('@/lib/daily-dashboard-data').then(({ getDailyData }) => { if (live) setToday(getDailyData(new Date())); }, () => { /* Home works without it. */ });
    return () => { live = false; };
  }, []);
  if (!today) return null;
  const { spell, herb, crystal, journalPrompt, affirmation } = today;
  return <section aria-labelledby="home-practice" className="rounded-2xl border border-border bg-card p-4">
    <p className="text-xs text-primary">Today’s practice · {spell.duration}</p>
    <h2 id="home-practice" className="font-heading text-xl text-foreground">{spell.name}</h2>
    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{spell.description}</p>
    <details className="mt-2">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm text-primary underline underline-offset-4">Herb, crystal and journal prompt</summary>
      <dl className="space-y-3 text-sm">
        <div><dt className="text-foreground">{herb.name}</dt><dd className="text-muted-foreground">{herb.uses}</dd></div>
        <div><dt className="text-foreground">{crystal.name}</dt><dd className="text-muted-foreground">{crystal.uses}</dd></div>
        <div><dt className="text-foreground">Write about it</dt><dd className="text-muted-foreground">{journalPrompt}</dd></div>
        <div><dt className="text-foreground">Say it aloud</dt><dd className="text-muted-foreground">{affirmation}</dd></div>
      </dl>
      <Link className={bridgeSecondary + ' !px-0'} to="/grimoire">Write in my Grimoire</Link>
    </details>
  </section>;
}

export function ComingUp() {
  const [events, setEvents] = useState<AstroEvent[]>([]);
  useEffect(() => {
    let live = true;
    // The moon changes sign every two or three days. Leave those to the full calendar.
    import('@/lib/astro-feed').then(({ getUpcomingEvents }) => {
      if (live) setEvents(getUpcomingEvents(new Date(), 30).filter(event => event.kind !== 'moon_ingress').slice(0, 3));
    }, () => { /* Home works without it. */ });
    return () => { live = false; };
  }, []);
  if (!events.length) return null;
  return <section aria-labelledby="home-coming-up" className="rounded-2xl border border-border bg-card p-4">
    <h2 id="home-coming-up" className="font-heading text-xl text-foreground">Coming up in the sky</h2>
    <ul className="divide-y divide-border">{events.map(event => <li key={event.kind + event.date.toISOString()} className="flex items-baseline gap-3 py-3 text-sm">
      <time dateTime={event.date.toISOString()} className="w-14 shrink-0 text-primary">{event.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>
      <span className="text-foreground"><span aria-hidden="true">{event.glyph}</span> {event.label}</span></li>)}</ul>
    <Link className={bridgeSecondary + ' !px-0'} to="/calendar">Open the Cosmic Calendar</Link>
  </section>;
}
