/**
 * @vitest-environment jsdom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyticsKey } from '@/lib/web-analytics';
import CookieBanner from '../CookieBanner';

const banner = () => screen.queryByRole('region', { name: 'Website analytics' });
const scripts = () => document.head.querySelectorAll('script[src*="scc-c2"]');
const store = (analytics: boolean, timestamp = Date.now()) => localStorage.setItem(analyticsKey, JSON.stringify({ analytics, timestamp }));
const saved = () => JSON.parse(localStorage.getItem(analyticsKey) || 'null');
const allow = () => fireEvent.click(screen.getByRole('button', { name: 'Allow analytics' }));

function reset() {
  cleanup();
  localStorage.clear();
  scripts().forEach(script => script.remove());
  delete window.__SCC_INIT__;
  delete window._allowCT;
  delete window._trfd;
  window._signalsDataLayer = [];
}
beforeEach(reset);
afterEach(() => { vi.unstubAllEnvs(); reset(); });

describe('choosing', () => {
  it('asks when nothing is stored and tracks nothing meanwhile', () => {
    render(<CookieBanner />);
    expect(banner()).toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
    expect(window._allowCT).toBe(false);
  });
  it.each([[true, 'Allow analytics'], [false, 'Decline']] as const)('saves the choice %s and announces it', (consented, button) => {
    const changed = vi.fn();
    window.addEventListener('cookie-consent-changed', changed);
    render(<CookieBanner />);
    fireEvent.click(screen.getByRole('button', { name: button }));
    window.removeEventListener('cookie-consent-changed', changed);
    expect(saved()).toEqual({ analytics: consented, timestamp: expect.any(Number) });
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ detail: { consented } }));
    expect(window._allowCT).toBe(consented);
    expect(banner()).toBeNull();
  });
  it.each([true, false])('remembers a stored choice of %s', analytics => {
    store(analytics);
    render(<CookieBanner />);
    expect(banner()).toBeNull();
    expect(window._allowCT).toBe(analytics);
  });
  it('asks again after a year', () => {
    store(true, Date.now() - 366 * 86_400_000);
    render(<CookieBanner />);
    expect(banner()).toBeInTheDocument();
    expect(window._allowCT).toBe(false);
  });
  it('stops and asks again when consent is withdrawn', () => {
    store(true);
    render(<CookieBanner />);
    act(() => { window.revokeAnalyticsConsent?.(); });
    expect(window._allowCT).toBe(false);
    expect(saved()).toBeNull();
    expect(banner()).toBeInTheDocument();
  });
});

describe('inside another page', () => {
  const parent = {} as MessageEventSource;
  beforeEach(() => { Object.defineProperty(window, 'parent', { value: parent, configurable: true }); });
  afterEach(() => { Object.defineProperty(window, 'parent', { value: window, configurable: true }); });

  it('stays hidden, and no message from the parent can grant consent', () => {
    render(<CookieBanner />);
    for (const type of ['RESET_INITIAL_BUILD_HIDE', 'INITIAL_BUILD_COMPLETE', 'SOME_OTHER_MESSAGE'])
      act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type }, source: parent })); });
    expect(banner()).toBeNull();
    expect(saved()).toBeNull();
    expect(window._allowCT).toBeFalsy();
    expect(scripts()).toHaveLength(0);
  });
});

describe('tracking after consent', () => {
  it('loads the script once, across remounts', () => {
    const { unmount } = render(<CookieBanner />);
    allow();
    expect(scripts()).toHaveLength(1);
    unmount();
    render(<CookieBanner />);
    expect(scripts()).toHaveLength(1);
  });
  it('identifies the app, with the site when it is known', () => {
    render(<CookieBanner />);
    allow();
    expect(window._trfd).toEqual([{ ap: 'airo-app-builder' }]);
    reset();
    vi.stubEnv('SITE_ID', 'test-site-abc123');
    render(<CookieBanner />);
    allow();
    expect(window._trfd).toEqual([{ ap: 'airo-app-builder', websiteId: 'test-site-abc123' }]);
  });
  it('counts the page but never clicks', () => {
    render(<CookieBanner />);
    allow();
    const button = document.body.appendChild(document.createElement('button'));
    act(() => { button.click(); });
    button.remove();
    expect(window._signalsDataLayer).toEqual([expect.objectContaining({ schema: 'add_virtual_page_view', data: { virtualPath: '/' } })]);
  });
});
