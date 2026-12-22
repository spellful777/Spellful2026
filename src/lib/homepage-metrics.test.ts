import {analyticsKey} from '@/lib/web-analytics';
import { afterEach, expect, it, vi } from 'vitest';
import { recordHomepageMetric } from './academy-metrics';
import { homepageEvents } from './academy-metric-keys';

afterEach(() => {
  localStorage.removeItem(analyticsKey);
  vi.unstubAllGlobals();
});

it('does not record homepage events without explicit consent', () => {
  const send = vi.fn().mockResolvedValue({});
  vi.stubGlobal('fetch', send);
  localStorage.removeItem(analyticsKey);
  expect(recordHomepageMetric('home-view')).toBe(false);
  localStorage.setItem(analyticsKey, JSON.stringify({analytics:false}));
  expect(recordHomepageMetric('home-signup-click')).toBe(false);
  expect(send).not.toHaveBeenCalled();
});

it('sends only aggregate event names without credentials after consent', () => {
  const send = vi.fn().mockResolvedValue({});
  vi.stubGlobal('fetch', send);
  localStorage.setItem(analyticsKey, JSON.stringify({analytics:true,timestamp:Date.now()}));
  for (const metric of homepageEvents) {
    expect(recordHomepageMetric(metric)).toBe(true);
    expect(send).toHaveBeenLastCalledWith('/api/academy/metrics', expect.objectContaining({
      method:'POST', credentials:'omit', body:JSON.stringify({metric}), keepalive:true
    }));
  }
});
