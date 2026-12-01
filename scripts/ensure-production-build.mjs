import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { restoreHostedBuild } from './hosted-build.mjs';
import { prepareMediaRuntime } from './media-runtime.mjs';

const fullBuild = process.argv.includes('--build');
// Restoring a prebuilt app can bypass npm installation entirely. Prepare the
// existing media tools before that early return. iOS/macOS build-only work does
// not need the Linux server runtime; starting a server still verifies its tools.
if (!fullBuild || (process.platform === 'linux' && process.arch === 'x64')) {
  await prepareMediaRuntime().catch(() => {
    // A media dependency failure must not take down the rest of the site.
    console.error('spark.media.runtime.unavailable: check media cache permissions and npm registry access');
  });
}

// GoDaddy can promote the preview's client files without running the SSR build.
const needsClient = fullBuild || !existsSync('dist/client/index.html');
const needsServer = fullBuild || !existsSync('dist/server.bundle.mjs') || !existsSync('dist/bin');

// A complete prebuilt archive can start outside Nomad as well. Its release marker
// must be available on the first request, including when no build step ran.
const needsMarker = existsSync('scripts/hosted-build/manifest.json') && !existsSync('dist/client/spellful-build.json');
if (needsClient || needsServer || needsMarker || process.env.NOMAD_TASK_DIR) {
  let hasVite = true;
  try {
    import.meta.resolve('vite');
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    hasVite = false;
  }
  if ((!fullBuild || !hasVite || process.env.NOMAD_TASK_DIR) &&
      restoreHostedBuild({ complete: !needsClient && !needsServer })) process.exit(0);
  if (!needsClient && !needsServer) process.exit(0);

  // The preview archive can also contain node_modules from the previous revision.
  if (!hasVite) {
    console.info('Installing locked production dependencies for the missing build');
    const cache = mkdtempSync(join(tmpdir(), 'spellful-npm-'));
    try {
      execFileSync('npm', ['ci', '--omit=dev', '--cache', cache, '--no-audit', '--no-fund'], {
        stdio: 'inherit',
      });
    } finally {
      rmSync(cache, { recursive: true, force: true });
    }
  }
  if (needsClient) {
    console.info('Building missing Spellful client files');
    // Release the client module graph before bundling the server on the Linux host.
    const viteCli = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')));
    execFileSync(process.execPath, [viteCli, 'build'], { stdio: 'inherit' });
  }
  if (needsServer) {
    console.info('Building missing Spellful server bundle');
    // GoDaddy already installs these packages. Bundling their source at startup
    // exceeds the preview container's memory limit.
    const { dependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const { build } = await import('vite');
    await build({
      ssr: fullBuild && !process.env.NOMAD_TASK_DIR ? {} : { external: Object.keys(dependencies) },
      build: { ssr: 'src/server/entry.ts' },
    });
  }
}
