/** Where this visit came from, read from the tagged link, the app's browser or the referrer. */
export type VisitSource = 'tiktok' | 'instagram' | 'other';
const key = 'spellful:visit-source';

export function detectVisitSource(search: string, userAgent: string, referrer: string): VisitSource {
  const tag = (new URLSearchParams(search).get('utm_source') ?? '').toLowerCase();
  if (tag) return tag.includes('tiktok') ? 'tiktok' : /instagram|^ig$/.test(tag) ? 'instagram' : 'other';
  if (/musical_ly|BytedanceWebview|TikTok/i.test(userAgent)) return 'tiktok';
  if (/Instagram/i.test(userAgent)) return 'instagram';
  let host = '';
  try { host = new URL(referrer).hostname; } catch { /* No referrer. */ }
  if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok';
  if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
  return 'other';
}

/** The first answer lasts for the browser session, so later pages keep the original source. */
export function visitSource(): VisitSource {
  if (typeof window === 'undefined') return 'other';
  try {
    const saved = sessionStorage.getItem(key);
    if (saved === 'tiktok' || saved === 'instagram' || saved === 'other') return saved;
  } catch { /* Detect again below. */ }
  const source = detectVisitSource(location.search, navigator.userAgent, document.referrer);
  try { sessionStorage.setItem(key, source); } catch { /* Detection repeats without storage. */ }
  return source;
}
