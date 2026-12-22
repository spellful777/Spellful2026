import {readAnalyticsChoice} from './web-analytics';

export function getAnalyticsConsent(): boolean {
  return readAnalyticsChoice()===true;
}

/**
 * Registers a callback that fires whenever the visitor accepts or declines
 * the cookie banner. Returns a cleanup function to remove the listener.
 *
 * @example
 * const cleanup = onConsentChange((consented) => {
 *   if (consented) initMyTracker();
 * });
 * // Later: cleanup();
 */
export function onConsentChange(callback: (consented: boolean) => void): () => void {
  function handler(event: Event): void {
    const e = event as CustomEvent<{ consented: boolean }>;
    callback(e.detail.consented);
  }
  window.addEventListener('cookie-consent-changed', handler);
  return () => window.removeEventListener('cookie-consent-changed', handler);
}
