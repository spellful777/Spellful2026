#!/usr/bin/env node
// Select only the verified build 18 for Spellful's existing iOS 1.0 draft.
// This helper cannot submit a review, release an app or change availability.
import { sign } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createAppStoreClient } from './app-store-status.mjs';

const ORIGIN = 'https://api.appstoreconnect.apple.com';
const BUNDLE_ID = 'com.spellful.app', BUILD_NUMBER = '18', VERSION = '1.0';
const validId = value => typeof value === 'string' && /^[A-Za-z0-9-]{1,150}$/.test(value);
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
class SelectionGuardError extends Error {}
const requireCondition = (condition, message) => { if (!condition) throw new SelectionGuardError(message); };

function unique(response, type, label) {
  requireCondition(Array.isArray(response.data) && response.data.length === 1
    && !response.links?.next && !(response.meta?.paging?.total > 1), `${label} could not be uniquely resolved.`);
  const row = response.data[0];
  requireCondition(row.type === type && validId(row.id), `${label} has an invalid resource identity.`);
  return row;
}

async function readDraftSelection(get, versionId, buildId) {
  const [version, relationship] = await Promise.all([
    get(`/v1/appStoreVersions/${versionId}`, {
      'fields[appStoreVersions]': 'versionString,platform,appStoreState,releaseType',
    }),
    get(`/v1/appStoreVersions/${versionId}/relationships/build`),
  ]);
  const row = version.data, attributes = row?.attributes;
  requireCondition(row?.type === 'appStoreVersions' && row.id === versionId
    && attributes?.versionString === VERSION && attributes.platform === 'IOS', 'The existing iOS 1.0 version identity changed.');
  requireCondition(attributes.appStoreState === 'PREPARE_FOR_SUBMISSION', 'The app version is no longer an unsubmitted draft.');
  requireCondition(['MANUAL', 'AFTER_APPROVAL', 'SCHEDULED'].includes(attributes.releaseType), 'The existing release setting could not be verified.');
  requireCondition(relationship.data === null || (relationship.data?.type === 'builds'
    && relationship.data.id === buildId), 'A different build is already selected. Preserve that choice and inspect App Store Connect.');
  return { state: attributes.appStoreState, releaseType: attributes.releaseType,
    selectedBuild: relationship.data === null ? null : BUILD_NUMBER };
}

export async function readBuildSelectionPlan(get, buildNumber = BUILD_NUMBER) {
  requireCondition(buildNumber === BUILD_NUMBER, 'This helper is restricted to candidate build 18.');
  const app = unique(await get('/v1/apps', {
    'filter[bundleId]': BUNDLE_ID, 'fields[apps]': 'bundleId', limit: 2,
  }), 'apps', 'Spellful');
  requireCondition(app.attributes?.bundleId === BUNDLE_ID, 'The resolved app does not have the Spellful bundle ID.');
  const [versions, builds] = await Promise.all([
    get(`/v1/apps/${app.id}/appStoreVersions`, {
      'filter[platform]': 'IOS', 'filter[versionString]': VERSION,
      'fields[appStoreVersions]': 'versionString,platform', limit: 2,
    }),
    get('/v1/builds', {
      'filter[app]': app.id, 'filter[version]': BUILD_NUMBER, limit: 2,
      include: 'preReleaseVersion',
      'fields[builds]': 'version,expired,processingState,buildAudienceType,usesNonExemptEncryption,preReleaseVersion',
      'fields[preReleaseVersions]': 'version,platform',
    }),
  ]);
  const version = unique(versions, 'appStoreVersions', 'iOS 1.0 app version');
  requireCondition(version.attributes?.versionString === VERSION && version.attributes.platform === 'IOS', 'The app version is not iOS 1.0.');
  const build = unique(builds, 'builds', 'Candidate build 18');
  const attributes = build.attributes;
  requireCondition(attributes?.version === BUILD_NUMBER && attributes.processingState === 'VALID'
    && attributes.expired === false && attributes.buildAudienceType === 'APP_STORE_ELIGIBLE'
    && attributes.usesNonExemptEncryption === false, 'Build 18 is not valid, unexpired, App Store eligible and export-compliance complete.');
  const preLink = build.relationships?.preReleaseVersion?.data;
  const pre = builds.included?.filter(row => row.type === 'preReleaseVersions' && row.id === preLink?.id) ?? [];
  requireCondition(preLink?.type === 'preReleaseVersions' && validId(preLink.id) && pre.length === 1
    && pre[0].attributes?.version === VERSION && pre[0].attributes.platform === 'IOS', 'Build 18 does not belong to the iOS 1.0 prerelease version.');
  const selection = await readDraftSelection(get, version.id, build.id);
  return { mode: 'READ_ONLY', bundleId: BUNDLE_ID, appId: app.id,
    version: VERSION, platform: 'IOS', versionResourceId: version.id,
    build: BUILD_NUMBER, buildResourceId: build.id, ...selection };
}

export function buildSelectionOperation(versionId, buildId) {
  requireCondition(validId(versionId) && validId(buildId), 'Build selection identifiers are invalid.');
  return { method: 'PATCH', path: `/v1/appStoreVersions/${versionId}/relationships/build`,
    body: { data: { type: 'builds', id: buildId } } };
}

export function createBuildSelectionWriter(env = process.env, fetchImpl = fetch) {
  const keyId = env.ASC_KEY_ID, issuer = env.ASC_ISSUER_ID;
  const privateKey = env.ASC_PRIVATE_KEY?.trim().replace(/^['"]|['"]$/g, '')
    .replace(/\\r\\n|\\n/g, '\n').replace(/\r\n/g, '\n');
  requireCondition(keyId && issuer && privateKey, 'Missing App Store Connect environment credentials.');
  return async (versionId, buildId) => {
    const operation = buildSelectionOperation(versionId, buildId);
    const now = Math.floor(Date.now() / 1000);
    const input = `${encode({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${encode({
      iss: issuer, iat: now, exp: now + 300, aud: 'appstoreconnect-v1',
    })}`;
    let token;
    try { token = `${input}.${sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; }
    catch { throw new SelectionGuardError('The App Store Connect signing key could not be loaded.'); }
    // Exactly one attempt. A timeout may have applied the selection; a new run
    // must first read its current state instead of blindly repeating a write.
    const response = await fetchImpl(new URL(operation.path, ORIGIN), {
      method: operation.method, redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(operation.body),
    });
    if (!response.ok) {
      const details = await response.json().catch(() => ({}));
      const codes = (details.errors ?? []).map(error => error.code).filter(code => /^[A-Z_0-9.]+$/.test(code));
      throw new SelectionGuardError(`Apple rejected the draft build selection (HTTP ${response.status}). ${codes.join(', ')}`);
    }
  };
}

export async function applyBuildSelection(get, write, buildNumber = BUILD_NUMBER) {
  const before = await readBuildSelectionPlan(get, buildNumber);
  // Recheck the mutable owner choice and draft/release state immediately before
  // the only supported mutation. No stale plan can be supplied by the caller.
  const guard = await readDraftSelection(get, before.versionResourceId, before.buildResourceId);
  requireCondition(guard.releaseType === before.releaseType, 'The release setting changed during preparation.');
  const changed = guard.selectedBuild === null;
  if (changed) await write(before.versionResourceId, before.buildResourceId);
  const after = await readBuildSelectionPlan(get, buildNumber);
  requireCondition(after.appId === before.appId && after.versionResourceId === before.versionResourceId
    && after.buildResourceId === before.buildResourceId && after.selectedBuild === BUILD_NUMBER,
  'The selected build could not be verified. Inspect the draft before resuming.');
  requireCondition(after.releaseType === before.releaseType, 'The release setting changed during build selection.');
  return { status: changed ? 'DRAFT_BUILD_SELECTED' : 'DRAFT_BUILD_ALREADY_SELECTED',
    submittedForReview: false, released: false, availabilityChanged: false, releaseTypeChanged: false,
    verification: after };
}

async function main() {
  const [number, flag, extra] = process.argv.slice(2);
  requireCondition(number === BUILD_NUMBER && (flag === undefined || flag === '--apply') && extra === undefined,
    'Usage: node scripts/app-store-select-build.mjs 18 [--apply]');
  const get = createAppStoreClient();
  const report = flag === '--apply'
    ? await applyBuildSelection(get, createBuildSelectionWriter(), number)
    : await readBuildSelectionPlan(get, number);
  const output = JSON.stringify(report, null, 2);
  console.log(output);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `\n## Spellful draft build selection\n\n\`\`\`json\n${output}\n\`\`\`\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(JSON.stringify({ error: 'Draft build selection stopped. Read the current draft before resuming; a prior selection may have succeeded.',
      reason: error instanceof SelectionGuardError ? error.message : 'A request or verification could not be completed.' }));
    process.exitCode = 1;
  });
}
