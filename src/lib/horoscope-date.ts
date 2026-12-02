/** A horoscope belongs to a civil calendar day, not a UTC instant. */
export function horoscopeDate(now: Date, timeZone: unknown): string {
  const zone = typeof timeZone === 'string' && /^[A-Za-z0-9_+/-]{1,100}$/.test(timeZone)
    ? timeZone : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now);
    const part = (type: string) => parts.find(p => p.type === type)?.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    // Legacy clients and invalid zones use the documented UTC fallback.
    return now.toISOString().slice(0, 10);
  }
}

export function deviceHoroscopeRequest(now = new Date()) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return {
    timeZone,
    date: horoscopeDate(now, timeZone),
    url: '/api/horoscope/today?' + new URLSearchParams({ timeZone }),
  };
}

/** Format the reading's date without shifting it into the viewer's time zone. */
export function formatHoroscopeDate(date: string, options: Intl.DateTimeFormatOptions = {
  weekday: 'long', month: 'long', day: 'numeric',
}): string {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
}
