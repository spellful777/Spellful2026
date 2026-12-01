#!/usr/bin/env node
// Update the selected build's notes and, when configured, an existing internal QA group.
import { sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createAppStoreClient } from './app-store-status.mjs';

const [buildNumber, notesPath] = process.argv.slice(2);
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

async function writeNotes(method, path, body) {
  const localization = /^\/v1\/betaBuildLocalizations(?:\/[A-Za-z0-9-]+)?$/.test(path);
  const internalAssignment = method === 'POST' && /^\/v1\/betaGroups\/[A-Za-z0-9-]+\/relationships\/builds$/.test(path);
  if (!['POST', 'PATCH'].includes(method) || (!localization && !internalAssignment)) {
    throw new Error('Only TestFlight notes and an existing QA group assignment are supported.');
  }
  const now = Math.floor(Date.now() / 1000);
  const input = `${encode({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' })}.${encode({
    iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 300, aud: 'appstoreconnect-v1',
  })}`;
  const privateKey = process.env.ASC_PRIVATE_KEY.trim().replace(/^['"]|['"]$/g, '')
    .replace(/\\r\\n|\\n/g, '\n').replace(/\r\n/g, '\n');
  const token = `${input}.${sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
  const response = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method, redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Apple rejected the TestFlight update (HTTP ${response.status}).`);
}

async function main() {
  if (!/^[1-9][0-9]*$/.test(buildNumber ?? '') || !notesPath) throw new Error('Pass a build number and notes file.');
  const notes = readFileSync(notesPath, 'utf8').trim();
  if (!notes || Buffer.byteLength(notes, 'utf8') > 4000) throw new Error('TestFlight notes must contain 1–4000 UTF-8 bytes.');
  const get = createAppStoreClient();
  const apps = await get('/v1/apps', { 'filter[bundleId]': 'com.spellful.app', limit: 2 });
  if (apps.data?.length !== 1) throw new Error('Could not uniquely resolve the existing Spellful app.');
  let build;
  for (let attempt = 0; attempt < 24; attempt++) {
    const response = await get('/v1/builds', { 'filter[app]': apps.data[0].id, 'filter[version]': buildNumber, limit: 2 });
    if (response.data?.length > 1) throw new Error('The requested build number is ambiguous.');
    build = response.data?.[0];
    if (build?.attributes?.processingState === 'VALID') break;
    if (build && build.attributes?.processingState !== 'PROCESSING') throw new Error('Apple did not validate the uploaded build. Inspect its processing result.');
    if (attempt < 23) await new Promise(resolve => setTimeout(resolve, 15_000));
  }
  if (!build || build.attributes.processingState !== 'VALID') {
    throw new Error('Apple is still processing the uploaded build. Re-run this metadata script after processing; do not upload the same build again.');
  }
  console.log(`Apple confirmed build ${buildNumber}: ${build.attributes.processingState}.`);
  const localizations = await get(`/v1/builds/${encodeURIComponent(build.id)}/betaBuildLocalizations`);
  const existing = localizations.data?.find(row => row.attributes?.locale === 'en-US');
  if (existing) {
    await writeNotes('PATCH', `/v1/betaBuildLocalizations/${existing.id}`, {
      data: { type: 'betaBuildLocalizations', id: existing.id, attributes: { whatsNew: notes } },
    });
  } else {
    await writeNotes('POST', '/v1/betaBuildLocalizations', {
      data: { type: 'betaBuildLocalizations', attributes: { locale: 'en-US', whatsNew: notes },
        relationships: { build: { data: { type: 'builds', id: build.id } } } },
    });
  }
  const verified = await get(`/v1/builds/${encodeURIComponent(build.id)}/betaBuildLocalizations`);
  if (!verified.data?.some(row => row.attributes?.locale === 'en-US' && row.attributes?.whatsNew === notes)) {
    throw new Error('TestFlight notes were written but could not be verified.');
  }
  console.log(`Verified What to Test for build ${buildNumber} (en-US).`);
  const details = await get(`/v1/builds/${encodeURIComponent(build.id)}/buildBetaDetail`);
  console.log(`TestFlight: internal=${details.data?.attributes?.internalBuildState}; external=${details.data?.attributes?.externalBuildState}.`);
  const groupName = process.env.ASC_INTERNAL_BETA_GROUP;
  if (groupName) {
    const groups = await get('/v1/betaGroups', { 'filter[app]': apps.data[0].id, 'filter[name]': groupName, limit: 10 });
    const matching = groups.data?.filter(row => row.attributes?.name === groupName && row.attributes?.isInternalGroup === true) ?? [];
    if (matching.length !== 1) throw new Error('The existing internal QA group could not be uniquely resolved. No group or tester was created.');
    const group = matching[0];
    const groupBuilds = () => get(`/v1/betaGroups/${encodeURIComponent(group.id)}/builds`, { limit: 200, 'fields[builds]': 'version' });
    if (!(await groupBuilds()).data?.some(row => row.id === build.id)) {
      await writeNotes('POST', `/v1/betaGroups/${group.id}/relationships/builds`, {
        data: [{ type: 'builds', id: build.id }],
      });
    }
    if (!(await groupBuilds()).data?.some(row => row.id === build.id)) throw new Error('Internal QA assignment could not be verified.');
    console.log(`Verified build ${buildNumber} in existing internal group ${groupName}.`);
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
