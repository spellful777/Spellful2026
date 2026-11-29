import { useState, useCallback } from 'react';

/**
 * Share Studio — unified share service for Spellful.
 *
 * On native iOS/Android (Capacitor), uses the OS share sheet via @capacitor/share.
 * On web, falls back to the Web Share API when available, then clipboard copy.
 *
 * Usage:
 *   import { shareContent } from '@/lib/share-studio';
 *   await shareContent({ title: 'My Reading', text: 'Three-card spread...', url: 'https://spellful.com/tarot' });
 */

export interface SharePayload {
  /** Short title shown in the share sheet */
  title?: string;
  /** Body text / tweet copy */
  text?: string;
  /** Canonical URL to share */
  url?: string;
  /** Optional: path to a local file URI (native only) */
  files?: string[];
}

export type ShareResult =
  | { method: 'native' }
  | { method: 'cancelled' }
  | { method: 'web-share-api' }
  | { method: 'clipboard'; copied: string }
  | { method: 'manual' };

/**
 * Returns true when running inside a Capacitor native container.
 * Safe to call during SSR — `window` is guarded.
 */
export function hasNativeShare(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
}

/**
 * Share content using the best available method for the current environment.
 */
export async function shareContent(payload: SharePayload): Promise<ShareResult> {
  const { title = 'Spellful', text = '' } = payload;
  const url = publicShareUrl(payload.url ?? 'https://spellful.com');

  // ── Native (Capacitor iOS / Android) ──────────────────────────────────────
  if (hasNativeShare()) {
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text, url, ...(payload.files?.length && { files: payload.files }), dialogTitle: title });
      return { method: 'native' };
    } catch (error) {
      if (error && typeof error === 'object' && (('name' in error && error.name === 'AbortError') || ('message' in error && /cancel|abort/i.test(String(error.message))))) return { method: 'cancelled' };
      if (payload.files?.length) throw error;
    }
  }

  // ── Web Share API (mobile browsers, some desktop) ─────────────────────────
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return { method: 'web-share-api' };
    } catch (error) {
      if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return { method: 'cancelled' };
    }
  }

  // ── Clipboard copy ────────────────────────────────────────────────────────
  const shareText = [text, url].filter(Boolean).join('\n');
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(shareText);
      return { method: 'clipboard', copied: shareText };
    } catch {
      // Clipboard blocked — fall through
    }
  }

  // Keep the destination under the member's control when clipboard access fails.
  window.prompt('Copy this link to share it', url);
  return { method: 'manual' };
}

/** Translate a bundled app route into a link recipients can open. */
export function publicShareUrl(value: string): string {
  const nativeOrigin = import.meta.env.VITE_IOS_API_ORIGIN || 'https://spellful.com';
  const url = new URL(value, typeof window === 'undefined' ? nativeOrigin : window.location.href);
  if (url.protocol === 'capacitor:' || url.protocol === 'ionic:') {
    return new URL(nativeOrigin).origin + url.pathname + url.search + url.hash;
  }
  return url.href;
}

/**
 * Build a canonical share URL for common Spellful content types.
 */
export function buildShareUrl(type: 'tarot' | 'profile' | 'spell' | 'horoscope' | 'moon', slug?: string): string {
  const base = new URL(publicShareUrl('/')).origin;
  switch (type) {
    case 'tarot':
      return `${base}/tarot`;
    case 'profile':
      return slug ? `${base}/u/${slug}` : base;
    case 'spell':
      return slug ? `${base}/spells/${slug}` : `${base}/spells`;
    case 'moon':
      return base + '/moon-calendar';
    case 'horoscope':
      return `${base}/horoscope`;
    default:
      return base;
  }
}

/**
 * React hook — returns a share function and a `copied` flag for UI feedback.
 *
 * Usage:
 *   const { share, copied } = useShare();
 *   <button onClick={() => share({ text: 'My reading', url: '...' })}>Share</button>
 *   {copied && <span>Copied!</span>}
 */
export function useShare() {
  const [copied, setCopied] = useState(false);

  const share = useCallback(async (payload: SharePayload) => {
    const result = await shareContent(payload);
    if (result.method === 'clipboard') {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
    return result;
  }, []);

  return { share, copied };
}
