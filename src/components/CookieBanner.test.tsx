import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { analyticsKey, reportPublicPage, setAnalyticsEnabled } from '@/lib/web-analytics';
import CookieBanner from './CookieBanner';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }));
const analytics = () => document.querySelector('script[src*="scc-c2"]');
const allow = () => fireEvent.click(screen.getByRole('button', { name: 'Allow analytics' }));

afterEach(() => {
  cleanup();
  setAnalyticsEnabled(false);
  localStorage.clear();
  analytics()?.remove();
  delete window.__SCC_INIT__;
  window.history.replaceState(null, '', '/');
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
});

describe('optional website analytics', () => {
  it('ignores legacy consent and preview messages, and honors decline', () => {
    localStorage.setItem('c2_analytics_consent', JSON.stringify({ analytics: true, timestamp: Date.now() }));
    render(<CookieBanner />);
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'INITIAL_BUILD_COMPLETE' } }));
    expect(analytics()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    expect(analytics()).toBeNull();
    expect(window._allowCT).toBe(false);
  });

  it('skips the native app even if a web choice exists', () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    localStorage.setItem(analyticsKey, JSON.stringify({ analytics: true, timestamp: Date.now() }));
    const { container } = render(<CookieBanner />);
    expect(container).toBeEmptyDOMElement();
    expect(analytics()).toBeNull();
  });

  it('reports only static public pages after explicit opt-in and stops on withdrawal', () => {
    window.history.replaceState(null, '', '/u/member-name?secret=value');
    render(<CookieBanner />);
    allow();
    expect(analytics()).toBeNull();
    for (const path of ['/messages', '/explore?q=private', '/u/member-name', '/about#secret', '/about']) {
      window.history.replaceState(null, '', path);
      reportPublicPage(window.location);
    }
    expect(analytics()).not.toBeNull();
    expect(window._signalsDataLayer).toEqual([{
      schema: 'add_virtual_page_view', version: 'v1', data: { virtualPath: '/about' },
    }]);
    act(() => { window.revokeAnalyticsConsent?.(); });
    window.history.replaceState(null, '', '/terms');
    reportPublicPage(window.location);
    expect(window._signalsDataLayer).toEqual([]);
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
  });
});
