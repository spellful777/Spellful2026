// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EMPTY_ADSENSE_RUNTIME_CONFIG, buildCanonicalAdSenseScript,
  loadAdSenseRuntimeConfig, resolveAdSenseTextFile } from './adsense-manifest';

const publisherId = 'ca-pub-1234567890123456';
const scriptHtml = `<script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisherId}"></script>`;
let directory: string | undefined;
afterEach(() => { if (directory) rmSync(directory, { recursive: true, force: true }); directory = undefined; });

describe('Spellful advertising is disabled', () => {
  it('cannot be enabled by a valid hosting runtime manifest', () => {
    directory = mkdtempSync(join(tmpdir(), 'spellful-no-ads-'));
    writeFileSync(join(directory, 'airo-adsense.json'), JSON.stringify({
      version: 1, enabled: true, publisherId, scriptSnippet: scriptHtml,
      adsTxt: { enabled: true, content: 'google.com, pub-123, DIRECT, f08c47fec0942fa0' },
      appAdsTxt: { enabled: true, content: 'google.com, pub-123, DIRECT, f08c47fec0942fa0' },
    }));
    expect(loadAdSenseRuntimeConfig(directory)).toEqual(EMPTY_ADSENSE_RUNTIME_CONFIG);
    expect(loadAdSenseRuntimeConfig(directory).scriptHtml).toBe('');
  });

  it('stays disabled for missing and malformed manifests without reading ad configuration', () => {
    directory = mkdtempSync(join(tmpdir(), 'spellful-no-ads-'));
    expect(loadAdSenseRuntimeConfig(directory)).toEqual(EMPTY_ADSENSE_RUNTIME_CONFIG);
    writeFileSync(join(directory, 'airo-adsense.json'), '{not-json');
    expect(loadAdSenseRuntimeConfig(directory)).toEqual(EMPTY_ADSENSE_RUNTIME_CONFIG);
  });

  it('rejects advertising output from direct legacy helper calls too', () => {
    const stale = { publisherId, scriptHtml, adsTxt: 'stale publisher', appAdsTxt: 'stale app publisher' };
    expect(buildCanonicalAdSenseScript(publisherId)).toBe('');
    expect(resolveAdSenseTextFile(stale, 'adsTxt')).toBeNull();
    expect(resolveAdSenseTextFile(stale, 'appAdsTxt')).toBeNull();
  });

  it('does not let a caller re-enable the shared disabled runtime object', () => {
    expect(Object.isFrozen(EMPTY_ADSENSE_RUNTIME_CONFIG)).toBe(true);
    expect(() => { EMPTY_ADSENSE_RUNTIME_CONFIG.scriptHtml = scriptHtml; }).toThrow();
    expect(loadAdSenseRuntimeConfig('unused').scriptHtml).toBe('');
  });
});
