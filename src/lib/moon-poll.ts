import { generateFullMoonMoments } from './moon-phase-engine';
export const moonPollChoices = ['Releasing', 'Resting', 'Celebrating', 'Just looking up'];
export const moonPollTitle = 'This Full Moon I’m…';
const day = 86400000;

/** Open from a day and a half before the exact full moon until a day and a half after it. */
export function openMoonPoll(now: Date) {
  const year = now.getUTCFullYear();
  const moon = generateFullMoonMoments(year - 1, year + 1).map(moment => moment.date)
    .find(date => Math.abs(date.getTime() - now.getTime()) <= 1.5 * day);
  return moon ? { source: 'moon-poll:' + moon.toISOString().slice(0, 10), closesAt: new Date(moon.getTime() + 1.5 * day) } : null;
}
