#!/usr/bin/env node
// Read-only App Store Connect inspection. Credentials and reviewer data never
// appear in the report. The existing testflight environment owns API access.
import { sign } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const API_ORIGIN = 'https://api.appstoreconnect.apple.com';
const BUNDLE_ID = 'com.spellful.app';
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

export function createAppStoreClient(env = process.env, fetchImpl = fetch) {
  const keyId = env.ASC_KEY_ID;
  const issuer = env.ASC_ISSUER_ID;
  const privateKey = env.ASC_PRIVATE_KEY?.trim().replace(/^['"]|['"]$/g, '')
    .replace(/\\r\\n|\\n/g, '\n').replace(/\r\n/g, '\n');
  if (!keyId || !issuer || !privateKey) throw new Error('Missing App Store Connect environment credentials.');
  return async function get(path, params = {}) {
    const allowedVersion = path.startsWith('/v1/')
      || /^\/v2\/appAvailabilities\/[A-Za-z0-9-]+(?:\/territoryAvailabilities)?$/.test(path);
    if (!allowedVersion || path.includes('://')) throw new Error('Invalid App Store Connect endpoint.');
    const url = new URL(path, API_ORIGIN);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    const now = Math.floor(Date.now() / 1000);
    const input = `${encode({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${encode({ iss: issuer, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' })}`;
    let token;
    try {
      token = `${input}.${sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
    } catch {
      throw new Error('The App Store Connect signing key could not be loaded.');
    }
    const response = await fetchImpl(url, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`App Store Connect returned HTTP ${response.status} for ${path}.`);
    return response.json();
  };
}

export async function readAppStoreStatus(get) {
  const apps = await get('/v1/apps', { 'filter[bundleId]': BUNDLE_ID, 'fields[apps]': 'name,bundleId', limit: 2 });
  if (apps.data?.length !== 1) throw new Error('The existing Spellful app could not be uniquely resolved.');
  const app = apps.data[0];
  const [buildResult, versionResult] = await Promise.all([
    get('/v1/builds', {
      'filter[app]': app.id, sort: '-uploadedDate', limit: 40,
      include: 'preReleaseVersion,buildBetaDetail',
      'fields[builds]': 'version,uploadedDate,expired,processingState,buildAudienceType,usesNonExemptEncryption,preReleaseVersion,buildBetaDetail',
      'fields[preReleaseVersions]': 'version,platform',
      'fields[buildBetaDetails]': 'internalBuildState,externalBuildState',
    }),
    get(`/v1/apps/${encodeURIComponent(app.id)}/appStoreVersions`, {
      'filter[platform]': 'IOS', limit: 10, include: 'build,appStoreVersionLocalizations',
      'fields[appStoreVersions]': 'versionString,appStoreState,releaseType,build,appStoreVersionLocalizations',
      'fields[builds]': 'version,processingState',
      'fields[appStoreVersionLocalizations]': 'locale,description,keywords,supportUrl',
    }),
  ]);
  const related = (result, linkage) => result.included?.find(row => row.type === linkage?.type && row.id === linkage?.id);
  const builds = (buildResult.data ?? []).map(build => {
    const a = build.attributes ?? {};
    const pre = related(buildResult, build.relationships?.preReleaseVersion?.data)?.attributes;
    const beta = related(buildResult, build.relationships?.buildBetaDetail?.data)?.attributes;
    return { build: a.version, version: pre?.version ?? null, processingState: a.processingState,
      audience: a.buildAudienceType ?? null, expired: a.expired, uploadedDate: a.uploadedDate,
      usesNonExemptEncryption: a.usesNonExemptEncryption ?? null,
      internalTesting: beta?.internalBuildState ?? null, externalTesting: beta?.externalBuildState ?? null };
  });
  const versions = (versionResult.data ?? []).map(version => {
    const a = version.attributes ?? {};
    const build = related(versionResult, version.relationships?.build?.data);
    const localizations = (version.relationships?.appStoreVersionLocalizations?.data ?? []).map(link => {
      const localization = related(versionResult, link)?.attributes ?? {};
      return { locale: localization.locale, hasDescription: !!localization.description?.trim(),
        hasKeywords: !!localization.keywords?.trim(), hasSupportUrl: !!localization.supportUrl?.trim() };
    });
    return { version: a.versionString, state: a.appStoreState, releaseType: a.releaseType,
      selectedBuild: build?.attributes?.version ?? null, localizations };
  });
  return { checkedAt: new Date().toISOString(), bundleId: BUNDLE_ID, appId: app.id,
    name: app.attributes?.name, builds, versions };
}

export async function assertUnusedBuild(get, appId, buildNumber) {
  if (!/^[1-9][0-9]*$/.test(buildNumber)) throw new Error('Build number must be a positive integer.');
  const found = await get('/v1/builds', { 'filter[app]': appId, 'filter[version]': buildNumber, limit: 1 });
  if (found.data?.length) throw new Error(`Build ${buildNumber} already exists. Choose an unused build number.`);
}

async function main() {
  const get = createAppStoreClient();
  const report = await readAppStoreStatus(get);
  if (process.argv[2] === '--assert-unused-build') {
    await assertUnusedBuild(get, report.appId, process.argv[3] ?? '');
  } else if (process.argv[2] === '--check-build') {
    const build = report.builds.find(row => row.build === process.argv[3]);
    if (!build || !['VALID', 'PROCESSING'].includes(build.processingState)) {
      throw new Error('The expected uploaded build is not yet visible as VALID or PROCESSING. Check App Store Connect before retrying an upload.');
    }
  }
  console.log(JSON.stringify(report, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `## Spellful Apple status\n\nChecked ${report.checkedAt}.\n\n` +
      `| App version | Public submission state | Selected build |\n| --- | --- | --- |\n` +
      report.versions.map(v => `| ${v.version} | ${v.state} | ${v.selectedBuild ?? 'None'} |`).join('\n') +
      '\n\n' + `| Build | Processing | Internal TestFlight | External TestFlight |\n| --- | --- | --- | --- |\n` +
      report.builds.slice(0, 8).map(b => `| ${b.build} | ${b.processingState} | ${b.internalTesting ?? 'Unknown'} | ${b.externalTesting ?? 'Unknown'} |`).join('\n') + '\n');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
