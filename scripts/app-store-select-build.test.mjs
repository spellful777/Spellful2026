import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { applyBuildSelection, readBuildSelectionPlan, buildSelectionOperation,
  createBuildSelectionWriter } from './app-store-select-build.mjs';

function fixture() {
  const state = {
    bundleId: 'com.spellful.app', selected: null, relationshipReads: 0,
    version: { versionString: '1.0', platform: 'IOS', appStoreState: 'PREPARE_FOR_SUBMISSION', releaseType: 'AFTER_APPROVAL' },
    build: { version: '18', processingState: 'VALID', expired: false,
      buildAudienceType: 'APP_STORE_ELIGIBLE', usesNonExemptEncryption: false },
    pre: { version: '1.0', platform: 'IOS' },
  };
  const writes = [];
  const get = async (path, params) => {
    if (path === '/v1/apps') {
      assert.equal(params['filter[bundleId]'], 'com.spellful.app');
      return { data: [{ type: 'apps', id: 'app-1', attributes: { bundleId: state.bundleId } }] };
    }
    const version = { type: 'appStoreVersions', id: 'version-1', attributes: { ...state.version } };
    if (path === '/v1/apps/app-1/appStoreVersions') {
      assert.equal(params['filter[platform]'], 'IOS'); assert.equal(params['filter[versionString]'], '1.0');
      return { data: [version] };
    }
    if (path === '/v1/builds') {
      assert.equal(params['filter[app]'], 'app-1'); assert.equal(params['filter[version]'], '18');
      return { data: [{ type: 'builds', id: 'build-18', attributes: { ...state.build },
        relationships: { preReleaseVersion: { data: { type: 'preReleaseVersions', id: 'pre-1' } } } }],
      included: [{ type: 'preReleaseVersions', id: 'pre-1', attributes: { ...state.pre } }] };
    }
    if (path === '/v1/appStoreVersions/version-1') return { data: version };
    if (path === '/v1/appStoreVersions/version-1/relationships/build') {
      state.relationshipReads++;
      return { data: state.selected === null ? null : { type: 'builds', id: state.selected } };
    }
    throw new Error('Unexpected fixture endpoint: ' + path);
  };
  const write = async (versionId, buildId) => {
    writes.push(buildSelectionOperation(versionId, buildId)); state.selected = buildId;
  };
  return { state, get, write, writes };
}

test('selects only build 18, verifies the unchanged draft and release setting, and resumes without another write', async () => {
  const f = fixture();
  assert.equal((await readBuildSelectionPlan(f.get)).selectedBuild, null);
  assert.equal(f.writes.length, 0);
  const result = await applyBuildSelection(f.get, f.write);
  assert.equal(result.status, 'DRAFT_BUILD_SELECTED');
  assert.equal(result.verification.selectedBuild, '18');
  assert.equal(result.verification.state, 'PREPARE_FOR_SUBMISSION');
  assert.equal(result.verification.releaseType, 'AFTER_APPROVAL');
  assert.equal(result.submittedForReview, false);
  assert.equal(result.released, false);
  assert.deepEqual(f.writes, [{ method: 'PATCH', path: '/v1/appStoreVersions/version-1/relationships/build',
    body: { data: { type: 'builds', id: 'build-18' } } }]);
  assert.equal((await applyBuildSelection(f.get, f.write)).status, 'DRAFT_BUILD_ALREADY_SELECTED');
  assert.equal(f.writes.length, 1);
});

test('refuses conflicting ownership, incomplete processing/export compliance and wrong app/platform/version before writing', async () => {
  const changes = [
    f => { f.state.bundleId = 'com.other.app'; },
    f => { f.state.selected = 'owner-selected-build'; },
    f => { f.state.version.appStoreState = 'WAITING_FOR_REVIEW'; },
    f => { f.state.version.versionString = '1.1'; },
    f => { f.state.version.platform = 'MAC_OS'; },
    f => { f.state.version.releaseType = null; },
    f => { f.state.build.version = '11'; },
    f => { f.state.build.processingState = 'PROCESSING'; },
    f => { f.state.build.expired = true; },
    f => { delete f.state.build.expired; },
    f => { f.state.build.buildAudienceType = 'INTERNAL_ONLY'; },
    f => { f.state.build.usesNonExemptEncryption = null; },
    f => { f.state.build.usesNonExemptEncryption = true; },
    f => { f.state.pre.version = '1.1'; },
    f => { f.state.pre.platform = 'MAC_OS'; },
  ];
  for (const change of changes) {
    const f = fixture(); change(f);
    await assert.rejects(applyBuildSelection(f.get, f.write));
    assert.equal(f.writes.length, 0);
  }
  await assert.rejects(readBuildSelectionPlan(async () => assert.fail('must not read'), '13'), /restricted/);
});

test('rejects ambiguous collections and rechecks an owner selection made after the initial read', async () => {
  const duplicate = fixture();
  await assert.rejects(applyBuildSelection(async (path, params) => {
    const response = await duplicate.get(path, params);
    if (path === '/v1/builds') response.data.push(structuredClone(response.data[0]));
    return response;
  }, duplicate.write), /uniquely/);
  assert.equal(duplicate.writes.length, 0);
  const stale = fixture();
  await assert.rejects(applyBuildSelection(async (path, params) => {
    if (path.endsWith('/relationships/build') && stale.state.relationshipReads === 1) stale.state.selected = 'owner-selected-build';
    return stale.get(path, params);
  }, stale.write), /different build/);
  assert.equal(stale.writes.length, 0);
});

test('read-back refuses a changed release setting or advanced submission state without another mutation', async () => {
  for (const change of [f => { f.state.version.releaseType = 'MANUAL'; }, f => { f.state.version.appStoreState = 'WAITING_FOR_REVIEW'; }]) {
    const f = fixture();
    await assert.rejects(applyBuildSelection(f.get, async (...ids) => { await f.write(...ids); change(f); }));
    assert.equal(f.writes.length, 1);
  }
});

test('the writer has one fixed PATCH shape, rejects path injection, never retries and hides error bodies', async () => {
  for (const invalid of ['..', '../appStoreVersionSubmissions', 'https://other.example', 'version/id', 'id\nvalue']) {
    assert.throws(() => buildSelectionOperation(invalid, 'build-18'), /invalid/);
    assert.throws(() => buildSelectionOperation('version-1', invalid), /invalid/);
  }
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  let requests = 0;
  const write = createBuildSelectionWriter({ ASC_KEY_ID: 'fixture-key', ASC_ISSUER_ID: 'fixture-issuer', ASC_PRIVATE_KEY: privateKey }, async (url, options) => {
    requests++;
    assert.equal(url.href, 'https://api.appstoreconnect.apple.com/v1/appStoreVersions/version-1/relationships/build');
    assert.equal(options.method, 'PATCH'); assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), { data: { type: 'builds', id: 'build-18' } });
    return { ok: false, status: 409, json: async () => assert.fail('must not read a private error body') };
  });
  await assert.rejects(write('version-1', 'build-18'), /HTTP 409/);
  assert.equal(requests, 1);
});
