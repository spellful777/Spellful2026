import { getAnalyticsConsent } from './analytics-consent';
import { academySearchTopics, type academySampleEvents, type homepageEvents } from './academy-metric-keys';

export function count(metric: string) {
  try {
    if (!getAnalyticsConsent()) return false;
    void fetch('/api/academy/metrics', {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metric }), keepalive: true,
    }).catch(() => {});
    return true;
  } catch { return false; /* Optional measurement cannot interrupt a lesson. */ }
}
export function recordAcademySample(metric: typeof academySampleEvents[number]) { count(metric); }
export function recordAcademyMiss(query: string) {
  const words = query.toLowerCase().split(/[^a-z]+/);
  const topic = academySearchTopics.find(t => words.includes(t) || words.includes(t + 's')) ?? 'other';
  count('miss-' + topic);
}

export function recordHomepageMetric(metric: typeof homepageEvents[number]) { return count(metric); }
