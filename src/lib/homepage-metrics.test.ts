import { afterEach, expect, it, vi } from 'vitest';
import { recordHomepageMetric } from './academy-metrics';
import { homepageEvents } from './academy-metric-keys';

afterEach(() => {
  localStorage.removeItem('c2_analytics_consent');
  vi.unstubAllGlobals();
});

it('does not record homepage events without explicit consent', () => {
  const send = vi.fn().mockResolvedValue({});
  vi.stubGlobal('fetch', send);
  localStorage.removeItem('c2_analytics_consent');
  expect(recordHomepageMetric('home-view')).toBe(false);
  localStorage.setItem('c2_analytics_consent', JSON.stringify({analytics:false}));
  expect(recordHomepageMetric('home-signup-click')).toBe(false);
  expect(send).not.toHaveBeenCalled();
});

it('sends only aggregate event names without credentials after consent', () => {
  const send = vi.fn().mockResolvedValue({});
  vi.stubGlobal('fetch', send);
  localStorage.setItem('c2_analytics_consent', JSON.stringify({analytics:true}));
  for (const metric of homepageEvents) {
    expect(recordHomepageMetric(metric)).toBe(true);
    expect(send).toHaveBeenLastCalledWith('/api/academy/metrics', expect.objectContaining({
      method:'POST', credentials:'omit', body:JSON.stringify({metric}), keepalive:true
    }));
  }
});
