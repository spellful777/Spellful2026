// @vitest-environment node
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import { createServer, preview } from 'vite';
import { describe, expect, it } from 'vitest';
import { noAdvertisingPlugin, rejectAdvertisingFiles } from './no-advertising-plugin';

describe('no-ad policy in each serving mode', () => {
  it.each(['standalone', 'vite', 'preview'] as const)('blocks stale ad declarations in %s while serving unrelated files', async mode => {
    const root = mkdtempSync(join(tmpdir(), 'spellful-no-ads-server-'));
    const publicDir = join(root, 'public');
    const dist = join(root, 'dist');
    mkdirSync(publicDir); mkdirSync(dist);
    const index = '<!doctype html><html><head><title>Spellful</title></head><body>Fixture</body></html>';
    writeFileSync(join(root, 'index.html'), index);
    for (const directory of [publicDir, dist]) {
      writeFileSync(join(directory, 'index.html'), index);
      writeFileSync(join(directory, 'ads.txt'), 'stale publisher declaration');
      writeFileSync(join(directory, 'app-ads.txt'), 'stale app publisher declaration');
      writeFileSync(join(directory, 'robots.txt'), 'User-agent: *\nDisallow:\n');
    }
    let server: NonNullable<Awaited<ReturnType<typeof createServer>>['httpServer']> | undefined;
    let shutdown: (() => Promise<void>) | undefined;
    try {
      if (mode === 'standalone') {
        const app = express();
        app.use(rejectAdvertisingFiles);
        app.use(express.static(publicDir));
        server = await new Promise<Server>(resolve => {
          const current = app.listen(0, '127.0.0.1', () => resolve(current));
        });
        shutdown = () => new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
      } else if (mode === 'vite') {
        const current = await createServer({ root, configFile: false, publicDir, logLevel: 'silent',
          plugins: [noAdvertisingPlugin()], server: { host: '127.0.0.1', port: 0 } });
        await current.listen();
        server = current.httpServer!;
        shutdown = () => current.close();
      } else {
        const current = await preview({ root, configFile: false, logLevel: 'silent',
          plugins: [noAdvertisingPlugin()], build: { outDir: dist }, preview: { host: '127.0.0.1', port: 0 } });
        server = current.httpServer;
        shutdown = () => new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
      }
      const address = server?.address();
      if (!address || typeof address === 'string') throw new Error('No fixture server address');
      const origin = `http://127.0.0.1:${address.port}`;
      for (const path of ['/ads.txt', '/app-ads.txt?cached=1', '/ads%2Etxt']) {
        const response = await fetch(origin + path);
        expect(response.status).toBe(404);
        expect(response.headers.get('cache-control')).toBe('no-cache');
        expect(await response.text()).toBe('Not found\n');
      }
      expect((await fetch(origin + '/robots.txt')).status).toBe(200);
      expect(await (await fetch(origin + '/robots.txt')).text()).toContain('User-agent: *');
    } finally {
      await shutdown?.();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
