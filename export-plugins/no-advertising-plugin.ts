import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

/** Prevent stale publisher declarations from surviving in a public asset folder. */
export function rejectAdvertisingFiles(req: IncomingMessage, res: ServerResponse, next: () => void): void {
  let pathname: string;
  try {
    pathname = new URL(decodeURIComponent((req.url ?? '').split('?')[0]), 'http://spellful.invalid').pathname;
  } catch { return next(); }
  if (!/^\/(?:app-)?ads\.txt\/?$/i.test(pathname)) return next();
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.end('Not found\n');
}

/** Apply the same no-ad policy to hosted Vite, local previews and standalone SSR. */
export function noAdvertisingPlugin(): Plugin {
  return {
    name: 'spellful-no-advertising',
    enforce: 'pre',
    configureServer(server) { server.middlewares.use(rejectAdvertisingFiles); },
    configurePreviewServer(server) { server.middlewares.use(rejectAdvertisingFiles); },
  };
}
