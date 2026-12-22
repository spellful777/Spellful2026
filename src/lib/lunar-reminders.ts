import { getUpcomingPhaseDates } from './moon-phase-engine';

// Use the member's chosen local time, even when the astronomical event
// has already happened earlier today. The alert expires at its own time.
export function lunarReminders(now: Date, hour: number, minute: number) {
  const lunar: Array<{at: number; title: string}> = [];
  let from = new Date(now);
  from.setHours(0, 0, 0, -1);
  for (let month = 0; month < 12; month++) {
    const next = getUpcomingPhaseDates(from).filter(p => p.phase === 'Full Moon' || p.phase === 'New Moon');
    if (!next.length) break;
    for (const p of next) {
      const local = new Date(p.date);
      local.setHours(hour, minute, 0, 0);
      if (local > now) lunar.push({at: local.getTime(), title: p.phase});
    }
    from = new Date(next[next.length - 1].date.getTime() + 3600000);
  }
  return lunar;
}
