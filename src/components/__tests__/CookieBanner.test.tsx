/**
 * @vitest-environment jsdom
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const key = 'spellful-web-analytics-v3';
const day = 86_400_000;
const banner = () => screen.queryByRole('region', { name: 'Website analytics' });
const scripts = () => document.head.querySelectorAll('script[src*="scc-c2"]');
const stored = () => JSON.parse(localStorage.getItem(key) ?? 'null');
const store = (analytics: boolean, timestamp = Date.now()) => localStorage.setItem(key, JSON.stringify({ analytics, timestamp }));
const views = () => (window._signalsDataLayer ?? []) as { schema: string }[];

// The last reported page is remembered by the module, so every test starts from a fresh one.
async function mount() {
  const { default: CookieBanner } = await import('../CookieBanner');
  return render(<CookieBanner />);
}
const click = (name: string) => act(async () => { await userEvent.setup().click(screen.getByRole('button', { name })); });

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  delete window.__SCC_INIT__; delete window._allowCT; delete window._trfd;
  window._signalsDataLayer = [];
  scripts().forEach(script => script.remove());
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllEnvs(); });

describe('asking for a choice', () => {
  it('asks when nothing is stored, and loads no tracking first', async () => {
    await mount();
    expect(banner()).toBeVisible();
    expect(window._allowCT).toBe(false);
    expect(scripts()).toHaveLength(0);
    expect(window._trfd).toBeUndefined();
  });

  it.each([['Allow analytics', true], ['Decline', false]] as const)('stores and announces "%s"', async (name, consented) => {
    const changed = vi.fn();
    await mount();
    window.addEventListener('cookie-consent-changed', changed);
    await click(name);
    window.removeEventListener('cookie-consent-changed', changed);
    expect(stored()).toEqual({ analytics: consented, timestamp: expect.any(Number) });
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({ detail: { consented } }));
    expect(window._allowCT).toBe(consented);
    expect(scripts()).toHaveLength(consented ? 1 : 0);
    expect(banner()).toBeNull();
  });

  it.each([true, false])('restores a stored choice of %s without asking again', async choice => {
    store(choice);
    await mount();
    expect(banner()).toBeNull();
    expect(window._allowCT).toBe(choice);
    expect(scripts()).toHaveLength(choice ? 1 : 0);
  });

  it('asks again after a year', async () => {
    store(true, Date.now() - 366 * day);
    await mount();
    expect(banner()).toBeVisible();
    expect(window._allowCT).toBe(false);
    expect(scripts()).toHaveLength(0);
  });

  it('does not carry over consent from the previous banner', async () => {
    localStorage.setItem('c2_analytics_consent', JSON.stringify({ analytics: true, timestamp: Date.now() }));
    await mount();
    expect(banner()).toBeVisible();
    expect(window._allowCT).toBe(false);
  });

  it('stops and asks again when consent is revoked', async () => {
    store(true);
    await mount();
    act(() => window.revokeAnalyticsConsent?.());
    expect(window._allowCT).toBe(false);
    expect(views()).toEqual([]);
    expect(stored()).toBeNull();
    expect(banner()).toBeVisible();
  });
});

describe('inside a preview frame', () => {
  const parent = {} as MessageEventSource;
  beforeEach(() => { Object.defineProperty(window, 'parent', { value: parent, configurable: true }); });
  afterEach(() => { Object.defineProperty(window, 'parent', { value: window, configurable: true }); });

  it.each(['RESET_INITIAL_BUILD_HIDE', 'INITIAL_BUILD_COMPLETE', 'SOME_OTHER_MESSAGE'])('never shows or grants consent after %s, even across a remount', async type => {
    const { unmount } = await mount();
    const send = () => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type }, source: parent })); });
    send();
    unmount();
    await mount();
    send();
    expect(banner()).toBeNull();
    expect(stored()).toBeNull();
    expect(window._allowCT).not.toBe(true);
    expect(scripts()).toHaveLength(0);
  });

  it('ignores even a stored choice', async () => {
    store(true);
    await mount();
    expect(window._allowCT).not.toBe(true);
    expect(scripts()).toHaveLength(0);
  });
});

describe('after consent', () => {
  it.each([['test-site-abc123', { ap: 'airo-app-builder', websiteId: 'test-site-abc123' }], ['', { ap: 'airo-app-builder' }]])('identifies the site when SITE_ID is "%s"', async (id, expected) => {
    vi.stubEnv('SITE_ID', id);
    store(true);
    await mount();
    expect(window._trfd).toEqual([expected]);
  });

  it('does not load the script twice', async () => {
    window.__SCC_INIT__ = true;
    store(true);
    await mount();
    expect(scripts()).toHaveLength(0);
  });

  it('reports the public page but never button clicks', async () => {
    store(true);
    await mount();
    const button = document.body.appendChild(document.createElement('button'));
    button.textContent = 'Private words';
    act(() => button.click());
    button.remove();
    expect(views()).toEqual([{ schema: 'add_virtual_page_view', version: 'v1', data: { virtualPath: '/' } }]);
  });
});
