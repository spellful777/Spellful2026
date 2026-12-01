import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function releaseIdentity(env) {
  const origins = { production: 'https://spellful.com', staging: 'https://avh0nx8j7l.c39.airoapp.ai' };
  const target = env.IOS_RELEASE_TARGET;
  if (!(target in origins) || env.VITE_IOS_API_ORIGIN !== origins[target]) {
    throw new Error('The iOS release target and API origin must match explicitly.');
  }
  if (!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? '') || !/^[1-9][0-9]*$/.test(env.BUILD_NUMBER ?? '')) {
    throw new Error('A source commit and positive build number are required.');
  }
  return { bundleId: 'com.spellful.app', version: '1.0', build: env.BUILD_NUMBER,
    target, apiOrigin: origins[target], sourceCommit: env.GITHUB_SHA };
}

export function recordRelease(root = '.', env = process.env) {
  const identity = releaseIdentity(env);
  const config = JSON.parse(readFileSync(join(root, 'capacitor.config.json'), 'utf8'));
  if (config.appId !== identity.bundleId || config.webDir !== 'dist/client' || config.server?.url) {
    throw new Error('The release must use the existing bundled Spellful app.');
  }
  const native = join(root, 'ios/App/App/public');
  const packageSource = readFileSync(join(root, 'ios/App/CapApp-SPM/Package.swift'), 'utf8');
  for (const plugin of ['CapacitorFilesystem', 'CapacitorShare', 'CapgoNativePurchases']) {
    if (!packageSource.includes(plugin)) throw new Error(`Capacitor sync did not include ${plugin}.`);
  }
  const files = ['index.html', ...readdirSync(join(native, 'assets'))
    .filter(name => /\.(js|css)$/.test(name)).map(name => `assets/${name}`)].sort();
  const hash = createHash('sha256');
  let includesOrigin = false;
  for (const name of files) {
    const bytes = readFileSync(join(native, name));
    hash.update(name + '\0').update(bytes);
    if (name.endsWith('.js') && bytes.includes(Buffer.from(identity.apiOrigin))) includesOrigin = true;
  }
  if (!includesOrigin) throw new Error('The bundled client does not contain the selected backend origin.');
  const manifest = { ...identity, webAssetsSha256: hash.digest('hex'), createdAt: new Date().toISOString() };
  writeFileSync(join(native, 'ios-release.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify(manifest, null, 2));
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { recordRelease(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
