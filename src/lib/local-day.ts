/** The calendar day where the person is, as YYYY-MM-DD. */
export function localDay(date = new Date()): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

const DAY = 86_400_000;
const parse = (day: string) => Date.parse(day + 'T00:00:00Z');

export function previousDay(day: string): string {
  return new Date(parse(day) - DAY).toISOString().slice(0, 10);
}

/** Trusts the day a browser sends only when it is today somewhere on Earth. Otherwise uses the UTC day. */
export function checkinDay(sent: unknown, now = new Date()): string {
  const utc = now.toISOString().slice(0, 10);
  if (typeof sent !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(sent)) return utc;
  const time = parse(sent);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== sent) return utc;
  // Local time runs from 12 hours behind UTC to 14 hours ahead.
  const first = new Date(now.getTime() - 12 * 3_600_000).toISOString().slice(0, 10);
  const last = new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
  return sent >= first && sent <= last ? sent : utc;
}
