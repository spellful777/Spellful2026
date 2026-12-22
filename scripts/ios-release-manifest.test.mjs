import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { releaseIdentity, recordRelease } from './ios-release-manifest.mjs';

const env = { IOS_RELEASE_TARGET: 'production', VITE_IOS_API_ORIGIN: 'https://spellful.com', GITHUB_SHA: 'a'.repeat(40), BUILD_NUMBER: '12' };
test('rejects mismatched backend, unknown target and missing provenance', () => {
  assert.equal(releaseIdentity(env).target, 'production');
  assert.equal(releaseIdentity({ ...env, IOS_RELEASE_TARGET: 'staging', VITE_IOS_API_ORIGIN: 'https://staging.spellful.com' }).target, 'staging');
  assert.throws(() => releaseIdentity({ ...env, IOS_RELEASE_TARGET: 'staging' }), /match/);
  assert.throws(() => releaseIdentity({ ...env, VITE_IOS_API_ORIGIN: 'https://staging.spellful.com' }), /match/);
  assert.throws(() => releaseIdentity({ ...env, IOS_RELEASE_TARGET: 'preview' }), /match/);
  assert.throws(() => releaseIdentity({ ...env, GITHUB_SHA: '' }), /source commit/);
});
test('checks the actual native copy and fails if a required synced plugin is missing', () => {
  const root = mkdtempSync(join(tmpdir(), 'spellful-release-manifest-'));
  try {
    mkdirSync(join(root, 'ios/App/App/public/assets'), { recursive: true });
    mkdirSync(join(root, 'ios/App/CapApp-SPM'), { recursive: true });
    writeFileSync(join(root, 'capacitor.config.json'), JSON.stringify({ appId: 'com.spellful.app', webDir: 'dist/client' }));
    writeFileSync(join(root, 'ios/App/App/public/index.html'), '<html></html>');
    writeFileSync(join(root, 'ios/App/App/public/assets/app.js'), 'const origin="https://spellful.com";');
    const plugins = join(root, 'ios/App/CapApp-SPM/Package.swift');
    writeFileSync(plugins, 'CapacitorFilesystem CapacitorShare CapgoNativePurchases');
    assert.equal(recordRelease(root, env).sourceCommit, env.GITHUB_SHA);
    writeFileSync(plugins, 'CapacitorShare CapgoNativePurchases');
    assert.throws(() => recordRelease(root, env), /CapacitorFilesystem/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
