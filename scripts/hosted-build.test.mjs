// @vitest-environment node
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { onTestFinished, test } from 'vitest';

test('hosted startup repairs missing and damaged compiled files on a warm start', () => {
  const root = mkdtempSync(join(tmpdir(), 'spellful-hosted-build-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  for (const dir of ['scripts', 'src', 'export-plugins', 'public', 'dist/bin', 'dist/client/assets', 'fixture-tools']) {
    mkdirSync(path(dir), { recursive: true });
  }
  for (const name of ['ensure-production-build.mjs', 'hosted-build.mjs', 'media-runtime.mjs']) {
    cpSync(new URL(name, import.meta.url), path('scripts/' + name));
  }
  for (const name of ['package-lock.json', 'vite.config.ts', 'postcss.config.js', 'tailwind.config.js',
    'tsconfig.json', 'tsconfig.node.json', 'index.html', 'airo-media.json']) {
    writeFileSync(path(name), '');
  }
  const script = path('dist/client/assets/app.js');
  const chunk = path('dist/bin/coven.js');
  writeFileSync(script, 'client');
  writeFileSync(chunk, 'server');
  writeFileSync(path('dist/client/index.html'), '<script src="/assets/app.js"></script>');
  writeFileSync(path('dist/server.bundle.mjs'), "import './bin/coven.js';");

  // The restore test needs no real encoders or downloads. Executable fixture
  // tools satisfy the startup preflight independently of the host environment.
  for (const name of ['ffmpeg', 'ffprobe']) {
    writeFileSync(path('fixture-tools/' + name), '#!' + process.execPath + '\nconsole.log("fixture tool");\n', { mode: 0o755 });
  }
  const env = { ...process.env, NOMAD_TASK_DIR: root, PATH: path('fixture-tools') + delimiter + process.env.PATH };
  const run = (...args) => execFileSync(process.execPath, args, { cwd: root, env, encoding: 'utf8' });
  const start = () => run('scripts/ensure-production-build.mjs');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('add', 'scripts', 'src', 'export-plugins', 'index.html', 'package-lock.json', 'airo-media.json',
    'vite.config.ts', 'tailwind.config.js', 'postcss.config.js', 'tsconfig.json', 'tsconfig.node.json');
  git('-c', 'user.name=Tester', '-c', 'user.email=qa@example.invalid', 'commit', '-qm', 'Synthetic release source');
  const sourceRevision = git('rev-parse', 'HEAD');
  run('scripts/hosted-build.mjs', '--pack-hosted-build');
  // Uploaded code archives contain the release manifest without the Git checkout.
  rmSync(path('.git'), { recursive: true });
  const release = JSON.parse(readFileSync(path('scripts/hosted-build/manifest.json'), 'utf8'));
  rmSync(path('dist'), { recursive: true });
  start();
  assert.equal(readFileSync(script, 'utf8'), 'client');

  assert.deepEqual(JSON.parse(readFileSync(path('dist/client/spellful-build.json'), 'utf8')),
    { revision: sourceRevision, packageSha256: release.sha256 });

  // A complete local extraction uses the same marker as the hosted startup.
  rmSync(path('dist/client/spellful-build.json'));
  const localEnv = { ...env };
  delete localEnv.NOMAD_TASK_DIR;
  execFileSync(process.execPath, ['scripts/ensure-production-build.mjs'], { cwd: root, env: localEnv });
  assert.deepEqual(JSON.parse(readFileSync(path('dist/client/spellful-build.json'), 'utf8')),
    { revision: sourceRevision, packageSha256: release.sha256 });

  // A healthy warm start should reuse the installed files.
  utimesSync(script, 1234, 1234);
  start();
  assert.equal(statSync(script).mtimeMs, 1234000);

  rmSync(script);
  start();
  assert.equal(readFileSync(script, 'utf8'), 'client');
  writeFileSync(chunk, 'broken'); // Same length as the original.
  start();
  assert.equal(readFileSync(chunk, 'utf8'), 'server');
});

function multipartFixture() {
  const root = mkdtempSync(join(tmpdir(), 'spellful-hosted-parts-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  for (const dir of ['scripts/hosted-build', 'src', 'export-plugins', 'public', 'dist/bin', 'dist/client/assets']) {
    mkdirSync(path(dir), { recursive: true });
  }
  for (const name of ['hosted-build.mjs', 'media-runtime.mjs']) {
    cpSync(new URL(name, import.meta.url), path('scripts/' + name));
  }
  for (const name of ['package-lock.json', 'vite.config.ts', 'postcss.config.js', 'tailwind.config.js',
    'tsconfig.json', 'tsconfig.node.json', 'index.html', 'airo-media.json']) writeFileSync(path(name), '');
  const content = randomBytes(9 * 1024 * 1024);
  writeFileSync(path('dist/client/assets/app.js'), content);
  writeFileSync(path('dist/bin/coven.js'), 'server');
  writeFileSync(path('dist/client/index.html'), '<script src="/assets/app.js"></script>');
  writeFileSync(path('dist/server.bundle.mjs'), "import './bin/coven.js';");
  const run = (...args) => execFileSync(process.execPath, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const pack = () => run('scripts/hosted-build.mjs', '--pack-hosted-build');
  const restore = () => run('--input-type=module', '-e',
    "import { restoreHostedBuild } from './scripts/hosted-build.mjs'; if (!restoreHostedBuild({ complete: true })) process.exit(2);");
  const release = () => JSON.parse(readFileSync(path('scripts/hosted-build/manifest.json'), 'utf8'));
  return { root, path, content, pack, restore, release };
}

test('multipart packaging preserves the exact archive and restores identical compiled bytes', () => {
  const { root, path, content, pack, restore, release } = multipartFixture();
  const expected = execFileSync('tar', ['--format=ustar', '--owner=0', '--group=0', '--mtime=1970-01-01',
    '-czf', '-', '-C', 'dist', '--null', '-T', '-'], {
    cwd: root, maxBuffer: 16 * 1024 * 1024,
    input: ['bin/coven.js', 'client/assets/app.js', 'client/index.html', 'server.bundle.mjs'].join('\0') + '\0',
  });
  writeFileSync(path('scripts/hosted-build/app.tar.gz.part-003'), 'obsolete');
  pack();
  const packaged = release();
  assert.deepEqual(packaged.parts, ['app.tar.gz.part-001', 'app.tar.gz.part-002']);
  assert.equal(existsSync(path('scripts/hosted-build/app.tar.gz')), false);
  assert.equal(existsSync(path('scripts/hosted-build/app.tar.gz.part-003')), false);
  const chunks = packaged.parts.map(name => readFileSync(path('scripts/hosted-build/' + name)));
  assert.ok(chunks.every(bytes => bytes.length > 0 && bytes.length <= 8 * 1024 * 1024));
  const combined = Buffer.concat(chunks);
  assert.ok(combined.equals(expected), 'splitting must preserve every original archive byte');
  assert.equal(createHash('sha256').update(combined).digest('hex'), packaged.sha256);
  rmSync(path('dist'), { recursive: true });
  restore();
  assert.ok(readFileSync(path('dist/client/assets/app.js')).equals(content));
  assert.equal(readFileSync(path('dist/bin/coven.js'), 'utf8'), 'server');

  // Repacking a smaller release returns to the legacy format and removes all old parts.
  writeFileSync(path('dist/client/assets/app.js'), 'small');
  pack();
  assert.equal(release().parts, undefined);
  assert.ok(existsSync(path('scripts/hosted-build/app.tar.gz')));
  assert.equal(readdirSync(path('scripts/hosted-build')).some(name => name.includes('.part-')), false);
  rmSync(path('dist'), { recursive: true });
  restore();
  assert.equal(readFileSync(path('dist/client/assets/app.js'), 'utf8'), 'small');
});

test('multipart restore rejects missing, corrupt, or unsafe parts before changing installed files', () => {
  const { path, pack, restore, release } = multipartFixture();
  pack();
  restore();
  const packaged = release();
  const part = path('scripts/hosted-build/' + packaged.parts[0]);
  const original = readFileSync(part);
  const script = path('dist/client/assets/app.js');
  utimesSync(script, 1234, 1234);
  const corrupt = Buffer.from(original);
  corrupt[0] ^= 1;
  writeFileSync(part, corrupt);
  assert.throws(restore, /Invalid hosted build checksum/);
  assert.equal(statSync(script).mtimeMs, 1234000);

  for (const invalidSize of [0, 8 * 1024 * 1024 + 1]) {
    writeFileSync(part, Buffer.alloc(invalidSize));
    assert.throws(restore, /Invalid hosted build archive part/);
    assert.equal(statSync(script).mtimeMs, 1234000);
  }

  rmSync(part);
  assert.throws(restore, /Missing hosted build archive part/);
  assert.equal(statSync(script).mtimeMs, 1234000);
  writeFileSync(part, original);

  for (const parts of [[], null, ['../app.tar.gz.part-001'], [packaged.parts[0], packaged.parts[0]], [...packaged.parts].reverse()]) {
    writeFileSync(path('scripts/hosted-build/manifest.json'), JSON.stringify({ ...packaged, parts }));
    assert.throws(restore, /Invalid hosted build archive parts/);
    assert.equal(statSync(script).mtimeMs, 1234000);
  }
  writeFileSync(path('scripts/hosted-build/manifest.json'), JSON.stringify(packaged));
  restore();
  assert.equal(statSync(script).mtimeMs, 1234000, 'a valid warm start should still reuse its installed files');
});
