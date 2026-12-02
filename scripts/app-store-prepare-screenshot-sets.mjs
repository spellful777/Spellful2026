import assert from 'node:assert/strict';
import { sign } from 'node:crypto';
import { createAppStoreClient } from './app-store-status.mjs';

const get = createAppStoreClient();
const app = await get('/v1/apps', { 'filter[bundleId]': 'com.spellful.app', limit: 2 });
assert.equal(app.data.length, 1);
assert.equal(app.data[0].id, '6839234489');
const versions = await get('/v1/apps/6839234489/appStoreVersions', { 'filter[platform]': 'IOS', 'filter[versionString]': '1.0' });
assert.equal(versions.data.length, 1);
const version = versions.data[0];
assert.equal(version.attributes.appStoreState, 'PREPARE_FOR_SUBMISSION');
const locales = await get('/v1/appStoreVersions/' + version.id + '/appStoreVersionLocalizations');
const local = locales.data.filter(row => row.attributes.locale === 'en-US');
assert.equal(local.length, 1);
const destination = '/v1/appStoreVersionLocalizations/' + local[0].id + '/appScreenshotSets';
const sets = async () => (await get(destination, { limit: 200 })).data;
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

async function reserve(display) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' });
  const payload = encode({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' });
  const signed = header + '.' + payload;
  const key = process.env.ASC_PRIVATE_KEY.trim().replace(/^['"]|['"]$/g, '').replace(/\\r\\n|\\n/g, '\n').replace(/\r\n/g, '\n');
  const token = signed + '.' + sign('sha256', Buffer.from(signed), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const response = await fetch('https://api.appstoreconnect.apple.com/v1/appScreenshotSets', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: display },
      relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: local[0].id } } } } })
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const codes = (error.errors ?? []).map(row => row.code).filter(code => /^[A-Z_0-9.]+$/.test(code));
    throw new Error('Apple screenshot-set reservation returned HTTP ' + response.status + ' ' + codes.join(', '));
  }
}
for (const display of ['APP_IPHONE_67', 'APP_IPAD_PRO_3GEN_129']) {
  if (!(await sets()).some(row => row.attributes.screenshotDisplayType === display)) await reserve(display);
  assert.ok((await sets()).some(row => row.attributes.screenshotDisplayType === display));
  console.log('Verified screenshot set', display);
}
