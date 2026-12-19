// Run after building/publishing: node scripts/seo-audit.mjs https://spellful.com
// Read-only, low concurrency; checks every listed public route as an anonymous visitor.
import { parse } from 'parse5';
import assert from 'node:assert/strict';
const origin = new URL(process.argv[2] || 'https://spellful.com').origin;
const canonicalOrigin = 'https://spellful.com';
const read = (url) => fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
const sitemap = await read(origin + '/sitemap.xml');
assert.equal(sitemap.status, 200);
const xml = await sitemap.text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1].replace(/&amp;/g, '&'));
assert.ok(urls.length >= 100, 'unexpectedly small or empty sitemap');
assert.equal(new Set(urls).size, urls.length, 'duplicate sitemap URL');
const robots = await read(origin + '/robots.txt');
assert.equal(robots.status, 200);
assert.ok((await robots.text()).includes('Sitemap: ' + canonicalOrigin + '/sitemap.xml'));
const issues = [];
const titles = new Map();
function collect(node, tag, found = []) {
  if (node.tagName === tag) found.push(node);
  for (const child of node.childNodes || []) collect(child, tag, found);
  return found;
}
const attr = (node, key) => node.attrs?.find(a => a.name === key)?.value;
const text = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(text).join('');
async function check(url) {
  const path = new URL(url).pathname;
  try {
    assert.equal(new URL(url).origin, canonicalOrigin, 'wrong sitemap origin');
    const res = await read(origin + path);
    assert.equal(res.status, 200);
    assert.ok(!/noindex/i.test(res.headers.get('x-robots-tag') || ''), 'noindex header');
    const doc = parse(await res.text());
    const meta = collect(doc, 'meta');
    assert.ok(!meta.some(n => attr(n, 'name')?.toLowerCase() === 'robots' && /noindex/i.test(attr(n, 'content') || '')), 'noindex meta');
    const canonical = collect(doc, 'link').filter(n => attr(n, 'rel') === 'canonical');
    assert.equal(canonical.length, 1, 'expected one canonical');
    assert.equal(attr(canonical[0], 'href'), url, 'canonical differs from sitemap');
    const title = collect(doc, 'title').map(text).join('').trim();
    assert.ok(title, 'missing title');
    if (titles.has(title)) issues.push(path + ': duplicate title with ' + titles.get(title));
    else titles.set(title, path);
    assert.ok(meta.some(n => attr(n, 'name') === 'description' && attr(n, 'content')?.trim()), 'missing description');
    assert.ok(collect(doc, 'h1').some(n => text(n).trim()), 'missing SSR H1');
    for (const script of collect(doc, 'script').filter(n => attr(n, 'type') === 'application/ld+json')) JSON.parse(text(script));
  } catch (err) { issues.push(path + ': ' + err.message); }
}
let cursor = 0;
await Promise.all(Array.from({length: 2}, async () => {
  while (cursor < urls.length) {
    await check(urls[cursor++]);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}));
for (const path of ['/account', '/dream-journal', '/grimoire', '/messages', '/community/notifications/123', '/tarot/share/missing']) {
  const res = await read(origin + path);
  if (res.ok && !/noindex/i.test(res.headers.get('x-robots-tag') || '')) issues.push(path + ': missing noindex header');
}
for (const path of ['/tarot/cards/seo-audit-nonexistent', '/astrology/seo-audit-nonexistent', '/dream-symbols/seo-audit-nonexistent', '/seo-audit-nonexistent']) {
  const res = await read(origin + path);
  if (res.status !== 404) issues.push(path + ': expected HTTP 404, got ' + res.status);
}
console.log('Audited ' + urls.length + ' public routes; ' + issues.length + ' issues');
for (const issue of issues) console.error(issue);
if (issues.length) process.exitCode = 1;
