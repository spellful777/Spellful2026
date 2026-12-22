// @vitest-environment node
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createMediaRuntime, MEDIA_PACKAGES } from './media-runtime.mjs';

let cache;
beforeEach(async () => { cache = await mkdtemp(join(tmpdir(), 'spellful-media-runtime-test-')); });
afterEach(async () => { await rm(cache, { recursive: true, force: true }); });
const binaryNames = ['ffmpeg', 'ffprobe'];
const options = run => ({ run, env: { SPELLFUL_MEDIA_RUNTIME_DIR: cache }, cwd: cache, platform: 'linux', arch: 'x64' });

it('uses exactly the two already pinned optional packages', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  for (const [name, version] of Object.entries(MEDIA_PACKAGES)) expect(pkg.optionalDependencies[name]).toBe(version);
});

it('reuses working system tools without creating a cache or invoking npm', async () => {
  const run = vi.fn(async command => {
    if (!binaryNames.includes(command)) throw new Error('unexpected install');
    return { stdout: command + ' version' };
  });
  expect(await createMediaRuntime(options(run)).prepare()).toEqual(binaryNames);
  expect(run.mock.calls.every(([, args]) => args.join(' ') === '-version')).toBe(true);
});

it('installs pinned packages once, makes binaries executable, and reuses the persistent cache', async () => {
  const run = vi.fn(async (command, args) => {
    if (command === 'npm') {
      const prefix = args[args.indexOf('--prefix') + 1];
      for (const [index, pkg] of Object.keys(MEDIA_PACKAGES).entries()) {
        const file = join(prefix, 'node_modules', pkg, binaryNames[index]);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, 'fixture executable', { mode: 0o600 });
      }
      return {};
    }
    if (existsSync(command) && (await stat(command)).mode & 0o111) return {};
    throw new Error('tool unavailable');
  });
  const runtime = createMediaRuntime(options(run));
  const [first, concurrent] = await Promise.all([runtime.prepare(), runtime.prepare()]);
  expect(concurrent).toEqual(first);
  expect(first.every(file => file.startsWith(cache))).toBe(true);
  const installs = run.mock.calls.filter(([command]) => command === 'npm');
  expect(installs).toHaveLength(1);
  expect(installs[0][1]).toEqual(expect.arrayContaining([
    '--ignore-scripts', '--no-save', '--package-lock=false',
    '@seydx/node-av-ffmpeg-linux-x64@7.1.0', '@ffprobe-installer/linux-x64@5.2.0',
  ]));
  expect(installs[0][2].timeout).toBe(120_000);
  expect(await createMediaRuntime(options(run)).prepare()).toEqual(first);
  expect(run.mock.calls.filter(([command]) => command === 'npm')).toHaveLength(1);
});

it('never downloads on a runtime lookup and fails clearly when startup installation cannot supply tools', async () => {
  const run = vi.fn(async command => {
    if (command === 'npm') return {};
    throw new Error('private registry detail must not escape');
  });
  const runtime = createMediaRuntime(options(run));
  await expect(runtime.resolveExecutables()).rejects.toThrow('could not prepare FFmpeg and FFprobe');
  expect(run.mock.calls.some(([command]) => command === 'npm')).toBe(false);
  await expect(runtime.prepare()).rejects.toThrow('Check the media runtime cache permissions and npm registry access');
  await expect(runtime.prepare()).rejects.toThrow('could not prepare FFmpeg and FFprobe');
  expect(run.mock.calls.filter(([command]) => command === 'npm')).toHaveLength(1);
});

it('does not attempt Linux package installation on another platform', async () => {
  const run = vi.fn(async () => { throw new Error('missing'); });
  await expect(createMediaRuntime({ ...options(run), platform: 'darwin', arch: 'arm64' }).prepare())
    .rejects.toThrow('Automatic media runtime installation supports Linux x64');
  expect(run.mock.calls.some(([command]) => command === 'npm')).toBe(false);
});
