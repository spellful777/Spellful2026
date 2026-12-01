/**
 * Spellful does not serve advertising. Keep these compatibility exports for
 * generated runtime callers, but never load or activate a hosting ad manifest.
 * Analytics, third-party embeds and hosting-injected code are separate concerns.
 */
export interface AdSenseRuntimeConfig {
  publisherId: string | null;
  scriptHtml: string;
  adsTxt: string | null;
  appAdsTxt: string | null;
}

export const EMPTY_ADSENSE_RUNTIME_CONFIG: AdSenseRuntimeConfig = Object.freeze({
  publisherId: null,
  scriptHtml: '',
  adsTxt: null,
  appAdsTxt: null,
});

export function buildCanonicalAdSenseScript(_publisherId: string): string { return ''; }
export function loadAdSenseRuntimeConfig(_baseDir: string): AdSenseRuntimeConfig {
  return EMPTY_ADSENSE_RUNTIME_CONFIG;
}
export function resolveAdSenseTextFile(
  _config: AdSenseRuntimeConfig,
  _key: 'adsTxt' | 'appAdsTxt',
): null { return null; }
