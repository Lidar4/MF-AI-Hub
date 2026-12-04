/**
 * MF AI Hub API server.
 *
 * Responsibilities: CORS for configured origins, security headers, session
 * cookies, rate limiting, JSON routing under /api, and static hosting of the
 * built SPA with an index.html fallback.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { config } from './lib/config.ts';
import { openDatabase } from './db/index.ts';
import { HttpError, readJson, sendError, sendJson, setSecurityHeaders } from './lib/http.ts';
import { matchRoute } from './routes/api.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

export function createApp() {
  const db = openDatabase(config.databasePath);
  const staticRoot = resolve(process.cwd(), 'dist');

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    setSecurityHeaders(res);

    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
      res.statusCode = 204;
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname.startsWith('/api/')) {
      const handler = matchRoute(req.method ?? 'GET', url.pathname) ??
        matchRoute(req.method ?? 'GET', normaliseApiPath(url.pathname));
      if (!handler) {
        sendJson(res, 404, { error: { code: 'not_found', message: `No route for ${req.method} ${url.pathname}` } });
        return;
      }
      try {
        await handler({ db, req, res, url, body: () => readJson(req) });
      } catch (err) {
        if (res.headersSent) {
          res.end();
          return;
        }
        if (err instanceof HttpError) {
          const retryAfter = (err as HttpError & { retryAfter?: number }).retryAfter;
          if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
        }
        sendError(res, err);
      }
      return;
    }

    serveStatic(req, res, url.pathname, staticRoot);
  });

  return { server, db, staticRoot };
}

/**
 * Collapses concrete ids onto the `:id` route patterns, e.g.
 *   /api/conversations/<id>      -> /api/conversations/:id
 *   /api/tasks/<id>/run          -> /api/tasks/:id/run
 * Ids are opaque hex strings, so fixed trailing verbs are matched literally.
 */
export function normaliseApiPath(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 3 || parts[0] !== 'api') return pathname;

  const [, resource, ...rest] = parts;
  const known = ['conversations', 'agents', 'tasks', 'plugins'];
  if (!known.includes(resource)) return pathname;

  if (rest.length === 1) return `/api/${resource}/:id`;
  if (rest.length === 2 && resource === 'tasks' && rest[1] === 'run') {
    return '/api/tasks/:id/run';
  }
  return pathname;
}

function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string, root: string): void {
  if (!existsSync(root)) {
    sendJson(res, 503, {
      error: { code: 'not_built', message: 'Frontend build not found. Run `npm run build` first.' }
    });
    return;
  }

  // Reject path traversal before touching the filesystem.
  const relative = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(root, relative);
  if (!filePath.startsWith(root)) {
    sendJson(res, 403, { error: { code: 'forbidden', message: 'Invalid path' } });
    return;
  }
  if (pathname === '/' || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = join(root, 'index.html');
  }
  const ext = extname(filePath);
  res.setHeader('Content-Type', MIME[ext] ?? 'application/octet-stream');
  const isHashedAsset = /\/assets\//.test(filePath);
  res.setHeader('Cache-Control', isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.statusCode = 200;
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(filePath).pipe(res);
}

const isMain = process.argv[1] && import.meta.url === `file://${resolve(process.argv[1])}`;
if (isMain) {
  const { server } = createApp();
  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[mf-ai-hub] API listening on http://0.0.0.0:${config.port} (env: ${config.nodeEnv})`);
    const providers = config.providerKeys;
    for (const [id, key] of Object.entries(providers)) {
      console.log(`[mf-ai-hub] provider ${id}: ${key ? 'configured' : 'no key'}`);
    }
  });
}
