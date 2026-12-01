import { execFile } from 'node:child_process';
import { constants, existsSync } from 'node:fs';
import { access, chmod, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';

// These are the existing optionalDependencies, also checked by the regression test.
export const MEDIA_PACKAGES = {
  '@seydx/node-av-ffmpeg-linux-x64': '7.1.0',
  '@ffprobe-installer/linux-x64': '5.2.0',
};
const tools = [
  { name: 'ffmpeg', package: '@seydx/node-av-ffmpeg-linux-x64' },
  { name: 'ffprobe', package: '@ffprobe-installer/linux-x64' },
];
const versionDirectory = 'ffmpeg-7.1.0-ffprobe-5.2.0';
const unavailable = () => new Error('Spellful could not prepare FFmpeg and FFprobe for photo and video uploads. Check the media runtime cache permissions and npm registry access, then restart.');

export function createMediaRuntime({
  run = promisify(execFile), cwd = process.cwd(), env = process.env,
  platform = process.platform, arch = process.arch,
  privateRoot = '/private', sharedRoot = '/shared-storage', home = homedir(), temporary = tmpdir(),
} = {}) {
  const require = createRequire(resolve(cwd, 'package.json'));
  let preparation;

  function prefixes() {
    if (env.SPELLFUL_MEDIA_RUNTIME_DIR) {
      if (!isAbsolute(env.SPELLFUL_MEDIA_RUNTIME_DIR)) throw unavailable();
      return [join(env.SPELLFUL_MEDIA_RUNTIME_DIR, versionDirectory)];
    }
    const roots = [
      ...(existsSync(privateRoot) ? [join(privateRoot, 'spellful-media-runtime')] : []),
      ...(existsSync(sharedRoot) ? [join(sharedRoot, 'private', 'spellful-media-runtime')] : []),
      join(env.XDG_CACHE_HOME && isAbsolute(env.XDG_CACHE_HOME) ? env.XDG_CACHE_HOME : join(home, '.cache'), 'spellful-media-runtime'),
      join(temporary, 'spellful-media-runtime'),
    ];
    return [...new Set(roots)].map(root => join(root, versionDirectory));
  }

  async function executable(command) {
    try {
      await run(command, ['-version'], { timeout: 5000, maxBuffer: 256 * 1024 });
      return command;
    } catch { return null; }
  }

  async function locate(tool) {
    const system = await executable(tool.name);
    if (system) return system;
    try {
      const installed = await executable(require.resolve(tool.package + '/' + tool.name));
      if (installed) return installed;
    } catch { /* The prebuilt app need not have node_modules. */ }
    for (const prefix of prefixes()) {
      const binary = join(prefix, 'node_modules', tool.package, tool.name);
      if (!existsSync(binary)) continue;
      const cached = await executable(binary);
      if (cached) return cached;
    }
    return null;
  }

  async function resolveExecutables() {
    const found = await Promise.all(tools.map(locate));
    if (found.some(value => !value)) throw unavailable();
    return found;
  }

  async function installMissing() {
    try { return await resolveExecutables(); } catch { /* Prepare once at startup. */ }
    if (platform !== 'linux' || arch !== 'x64') {
      throw new Error('Spellful photo and video uploads need system FFmpeg and FFprobe on this platform. Automatic media runtime installation supports Linux x64.');
    }
    let prefix;
    for (const candidate of prefixes()) {
      try {
        await mkdir(candidate, { recursive: true, mode: 0o700 });
        await access(candidate, constants.W_OK | constants.X_OK);
        prefix = candidate;
        break;
      } catch { /* Try the next writable cache, without changing project dependencies. */ }
    }
    if (!prefix) throw unavailable();
    try {
      await writeFile(join(prefix, 'package.json'), JSON.stringify({
        name: 'spellful-media-runtime', version: '1.0.0', private: true, dependencies: MEDIA_PACKAGES,
      }) + '\n', { mode: 0o600 });
      const args = ['install', '--prefix', prefix, '--no-save', '--package-lock=false',
        '--ignore-scripts', '--omit=dev', '--include=optional', '--no-audit', '--no-fund', '--workspaces=false',
        '--cache', join(prefix, 'npm-cache'),
        ...Object.entries(MEDIA_PACKAGES).map(([name, version]) => name + '@' + version)];
      const npmScript = env.npm_execpath && isAbsolute(env.npm_execpath) && existsSync(env.npm_execpath) ? env.npm_execpath : null;
      await run(npmScript ? process.execPath : 'npm', npmScript ? [npmScript, ...args] : args,
        { timeout: 120_000, maxBuffer: 1024 * 1024 });
      for (const tool of tools) {
        await chmod(join(prefix, 'node_modules', tool.package, tool.name), 0o755);
      }
      return await resolveExecutables();
    } catch {
      // Never forward npm output; a host's registry configuration may be private.
      throw unavailable();
    }
  }

  return {
    resolveExecutables,
    prepare: () => preparation ??= installMissing(),
  };
}

const runtime = createMediaRuntime();
// Requests only resolve available tools. They never install or download packages.
export const resolveMediaExecutables = () => runtime.resolveExecutables();
export const prepareMediaRuntime = () => runtime.prepare();
