import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { test } from 'node:test';
import { assertUnusedBuild, createAppStoreClient, readAppStoreStatus } from './app-store-status.mjs';

test('the status client signs only GET requests to Apple and does not follow redirects', async () => {
  const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const get = createAppStoreClient({ ASC_KEY_ID: 'fixture-key', ASC_ISSUER_ID: 'fixture-issuer',
    ASC_PRIVATE_KEY: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }) }, async (url, options) => {
    assert.equal(url.origin, 'https://api.appstoreconnect.apple.com');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    const [header, payload, signature] = options.headers.Authorization.slice(7).split('.');
    assert.equal(verify('sha256', Buffer.from(`${header}.${payload}`),
      { key: keys.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), true);
    const claims = JSON.parse(Buffer.from(payload, 'base64url'));
    assert.equal(claims.exp - claims.iat, 300);
    return { ok: true, json: async () => ({ data: [] }) };
  });
  await get('/v1/apps');
  await get('/v2/appAvailabilities/fixture-availability/territoryAvailabilities');
  await assert.rejects(() => get('https://example.invalid/v1/apps'), /Invalid.*endpoint/);
  await assert.rejects(() => get('/v2/unrelatedResource'), /Invalid.*endpoint/);
});

test('reports build and public-submission status without review credentials or metadata text', async () => {
  const get = async path => {
    if (path === '/v1/apps') return { data: [{ id: 'app', attributes: { name: 'Spellful' } }] };
    if (path === '/v1/builds') return {
      data: [{ attributes: { version: '11', processingState: 'VALID', usesNonExemptEncryption: false },
        relationships: { preReleaseVersion: { data: { type: 'preReleaseVersions', id: 'pre' } },
          buildBetaDetail: { data: { type: 'buildBetaDetails', id: 'beta' } } } }],
      included: [{ type: 'preReleaseVersions', id: 'pre', attributes: { version: '1.0' } },
        { type: 'buildBetaDetails', id: 'beta', attributes: { internalBuildState: 'IN_BETA_TESTING', externalBuildState: 'READY_FOR_BETA_SUBMISSION' } }],
    };
    return {
      data: [{ attributes: { versionString: '1.0', appStoreState: 'PREPARE_FOR_SUBMISSION' },
        relationships: { appStoreVersionLocalizations: { data: [{ type: 'appStoreVersionLocalizations', id: 'locale' }] } } }],
      included: [{ type: 'appStoreVersionLocalizations', id: 'locale', attributes: {
        locale: 'en-US', description: 'private draft text', keywords: 'draft', supportUrl: 'https://spellful.com/contact',
        demoAccountPassword: 'never-report-this',
      } }],
    };
  };
  const report = await readAppStoreStatus(get);
  assert.equal(report.builds[0].version, '1.0');
  assert.equal(report.builds[0].usesNonExemptEncryption, false);
  assert.equal(report.versions[0].state, 'PREPARE_FOR_SUBMISSION');
  assert.equal(report.versions[0].selectedBuild, null);
  assert.equal(report.versions[0].localizations[0].hasDescription, true);
  assert.doesNotMatch(JSON.stringify(report), /private draft|never-report-this/);
});

test('refuses duplicate or malformed build numbers before uploading', async () => {
  await assert.rejects(() => assertUnusedBuild(async () => ({ data: [{}] }), 'app', '11'), /already exists/);
  await assert.rejects(() => assertUnusedBuild(async () => assert.fail('must not request'), 'app', '11;echo'), /positive integer/);
  await assertUnusedBuild(async () => ({ data: [] }), 'app', '12');
});
