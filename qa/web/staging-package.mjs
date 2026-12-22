// Prepare the compiled web application in a new directory outside the checkout.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';

const target = resolve(process.argv[2] || resolve(tmpdir(), 'spellful-staging'));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
assert.match(revision, /^[a-f0-9]{40}$/);
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8' });
assert.equal(dirty.trim(), '', 'Build the staging package from a clean checkout');
await mkdir(target); // Never replace an existing package.
execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
await cp('dist', resolve(target, 'dist'), { recursive: true });
await writeFile(resolve(target, 'dist/client/spellful-build.json'), JSON.stringify({ revision }) + '\n');
const source = JSON.parse(await readFile('package.json', 'utf8'));
const entry = 'dist/server.bundle.mjs';
const start = 'node ' + entry;
const packaged = { name: source.name, version: source.version, type: 'module', main: entry,
  dependencies: source.dependencies, overrides: source.overrides,
  scripts: { build: 'node --check ' + entry, start, dev: start },
};
await writeFile(resolve(target, 'package.json'), JSON.stringify(packaged, null, 2) + '\n');
await cp('package-lock.json', resolve(target, 'package-lock.json'));
console.log('Prepared web staging package for ' + revision);
