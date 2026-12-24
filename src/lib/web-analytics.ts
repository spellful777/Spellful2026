import { Capacitor } from '@capacitor/core';

declare global {
  interface Window {
    _signalsDataLayer?: unknown[];
    _trfd?: unknown[];
    _allowCT?: boolean;
    revokeAnalyticsConsent?: () => void;
    __SCC_INIT__?: boolean;
  }
}

// Previous versions could accept from a preview message. Require a fresh choice.
export const analyticsKey = 'spellful-web-analytics-v3';
const duration = 365 * 86_400_000;
const publicPaths = new Set(['/', '/about', '/explore', '/spells', '/herbs', '/moon-calendar',
  '/tarot', '/birth-chart', '/witchtok', '/community',
  '/privacy', '/terms', '/community/help/getting-started', '/community/help/faq']);
let lastPage: string | undefined;

export function websiteOnly() {
  return typeof window !== 'undefined' && window.parent === window &&
    /^https?:$/.test(window.location.protocol) && !Capacitor.isNativePlatform();
}

export function readAnalyticsChoice(): boolean | undefined {
  if (!websiteOnly()) return;
  try {
    const choice = JSON.parse(localStorage.getItem(analyticsKey) || 'null');
    if (typeof choice?.analytics !== 'boolean' || !Number.isFinite(choice.timestamp)) return;
    const age = Date.now() - choice.timestamp;
    if (age >= 0 && age < duration) return choice.analytics;
  } catch { /* Missing storage never grants consent. */ }
}

export function setAnalyticsEnabled(enabled: boolean) {
  window._allowCT = enabled && readAnalyticsChoice() === true;
  if (!window._allowCT) {
    lastPage = undefined;
    window._signalsDataLayer = [];
  } else {
    reportPublicPage(window.location);
  }
  window.dispatchEvent(new CustomEvent('cookie-consent-changed', { detail: { consented: window._allowCT } }));
}

export function reportPublicPage({ pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  if (typeof window === 'undefined' || !window._allowCT || readAnalyticsChoice() !== true) return;
  // Reject dynamic paths and URLs carrying search, share or recovery data.
  if (!publicPaths.has(pathname) || search || hash || pathname !== window.location.pathname ||
      window.location.search || window.location.hash) {
    lastPage = undefined;
    return;
  }
  if (lastPage === pathname) return;
  lastPage = pathname;
  window._signalsDataLayer ??= [];
  if (!window.__SCC_INIT__) {
    window.__SCC_INIT__ = true;
    const appId: string | undefined = import.meta.env.SITE_ID;
    window._trfd ??= [];
    window._trfd.push({ ap: 'airo-app-builder', ...(appId ? { websiteId: appId } : {}) });
    const script = document.createElement('script');
    const host = location.hostname;
    script.src = host === 'localhost' || host.includes('dev-airoapp')
      ? 'https://img1.dev-wsimg.com/signals/js/clients/scc-c2/scc-c2.js'
      : host.includes('test-airoapp')
        ? 'https://img1.test-wsimg.com/signals/js/clients/scc-c2/scc-c2.min.js'
        : 'https://img1.wsimg.com/signals/js/clients/scc-c2/scc-c2.min.js';
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    document.head.appendChild(script);
  }
  window._signalsDataLayer.push({
    schema: 'add_virtual_page_view', version: 'v1', data: { virtualPath: pathname },
  });
}
