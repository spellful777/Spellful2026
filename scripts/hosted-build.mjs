import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const archive = 'scripts/hosted-build/app.tar.gz';
const manifest = 'scripts/hosted-build/manifest.json';
const installed = 'dist/.spellful-hosted-build';
const archiveDirectory = 'scripts/hosted-build';
const maxPartBytes = 8 * 1024 * 1024;
const partPattern = /^app\.tar\.gz\.part-\d{3,}$/;
const partName = index => `app.tar.gz.part-${String(index + 1).padStart(3, '0')}`;

function filesIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

const digest = data => createHash('sha256').update(data).digest('hex');

function hashFiles(paths) {
  const hash = createHash('sha256');
  for (const path of paths.sort()) hash.update(path + '\0' + digest(readFileSync(path)) + '\n');
  return hash.digest('hex');
}

function compilerInputs() {
  return ['package-lock.json', 'vite.config.ts', 'postcss.config.js', 'tailwind.config.js',
    'tsconfig.json', 'tsconfig.node.json', 'index.html', 'airo-media.json', 'scripts/media-runtime.mjs', ...filesIn('src'),
    ...filesIn('export-plugins')];
}

function inputHash() {
  return hashFiles(compilerInputs());
}

// A packaged source revision remains available when the host extracts without .git.
function committedRevision(paths) {
  try {
    const options = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] };
    const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=normal', '--', ...paths], options);
    if (status.trim()) return null;
    const sha = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], options).trim();
    return /^[a-f0-9]{40}$/.test(sha) ? sha : null;
  } catch { return null; }
}

function writeMarker(release) {
  const revision = committedRevision(['src','export-plugins','scripts/hosted-build', 'scripts/media-runtime.mjs', ...compilerInputs().filter(p => !p.includes('/'))])
    ?? release.sourceRevision;
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) return;
  writeFileSync('dist/client/spellful-build.json', JSON.stringify({ revision, packageSha256: release.sha256 }) + '\n');
}

// Public media is tracked and copied separately. Only fingerprint compiler output.
function compiledFiles() {
  return filesIn('dist').map(path => relative('dist', path)).filter(path =>
    path === 'server.bundle.mjs' || path.startsWith('bin/') ||
    (path !== 'client/spellful-build.json' && path.startsWith('client/') && !existsSync(join('public', relative('client', path))))
  ).sort();
}

function installedStamp(archiveHash) {
  return archiveHash + '\n' + hashFiles(compiledFiles().map(path => join('dist', path)));
}

function readArchive(release) {
  if (release.parts === undefined) return existsSync(archive) ? readFileSync(archive) : null;
  if (!Array.isArray(release.parts) || release.parts.length === 0 || release.parts.length > 999 ||
      release.parts.some((name, index) => name !== partName(index))) {
    throw Error('Invalid hosted build archive parts');
  }
  return Buffer.concat(release.parts.map(name => {
    const path = join(archiveDirectory, name);
    if (!existsSync(path)) throw Error(`Missing hosted build archive part: ${name}`);
    const details = lstatSync(path);
    if (!details.isFile() || details.size === 0 || details.size > maxPartBytes) {
      throw Error(`Invalid hosted build archive part: ${name}`);
    }
    return readFileSync(path);
  }));
}

export function restoreHostedBuild({ complete = false } = {}) {
  if (!existsSync(manifest)) return false;
  const release = JSON.parse(readFileSync(manifest, 'utf8'));
  if (release.inputs !== inputHash()) return false;
  const bytes = readArchive(release);
  if (!bytes) return false;
  if (release.sha256 !== digest(bytes)) throw Error('Invalid hosted build checksum');
  if (complete && existsSync(installed)) {
    const previousStamp = readFileSync(installed, 'utf8');
    if (previousStamp === installedStamp(release.sha256)) {
      writeMarker(release);
      return true;
    }
  }
  mkdirSync('dist/client', { recursive: true });
  cpSync('public', 'dist/client', { recursive: true });
  execFileSync('tar', ['-xzf', '-', '-C', 'dist'], { input: bytes });
  writeFileSync(installed, installedStamp(release.sha256));
  writeMarker(release);
  console.info('Restored the compiled Spellful client and server');
  return true;
}

if (process.argv.includes('--pack-hosted-build')) {
  const files = compiledFiles();
  if (!files.includes('server.bundle.mjs') || !files.includes('client/index.html') ||
      !files.some(path => path.startsWith('bin/'))) throw Error('Incomplete production build');
  mkdirSync('scripts/hosted-build', { recursive: true });
  execFileSync('tar', ['--format=ustar', '--owner=0', '--group=0', '--mtime=1970-01-01',
    '-czf', archive, '-C', 'dist', '--null', '-T', '-'], { input: files.join('\0') + '\0' });
  const bytes = readFileSync(archive);
  if (Math.ceil(bytes.length / maxPartBytes) > 999) throw Error('Hosted build exceeds the supported archive size');
  const parts = bytes.length > maxPartBytes
    ? Array.from({ length: Math.ceil(bytes.length / maxPartBytes) }, (_, index) => partName(index))
    : undefined;
  if (parts) {
    for (const [index, name] of parts.entries()) {
      writeFileSync(join(archiveDirectory, name), bytes.subarray(index * maxPartBytes, (index + 1) * maxPartBytes));
    }
  }
  writeFileSync(manifest, JSON.stringify({
    inputs: inputHash(), sha256: digest(bytes),
    ...(parts ? { parts } : {}),
    sourceRevision: committedRevision(['src', 'export-plugins', 'scripts/media-runtime.mjs', ...compilerInputs().filter(p => !p.includes('/'))]),
  }, null, 2) + '\n');
  if (parts) rmSync(archive);
  for (const name of readdirSync(archiveDirectory)) {
    if (partPattern.test(name) && !parts?.includes(name)) rmSync(join(archiveDirectory, name));
  }
}
