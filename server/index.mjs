import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTripNoteStore } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DEFAULT_DB_PATH = path.join(ROOT_DIR, 'data', 'tripnote.db');

const serveStatic = process.argv.includes('--serve-static') || process.env.SERVE_STATIC === '1';
const port = Number(process.env.PORT || (serveStatic ? 5173 : 3002));
const host = process.env.HOST || (serveStatic ? '0.0.0.0' : '127.0.0.1');
const dbPath = process.env.TRIPNOTE_DB_PATH || DEFAULT_DB_PATH;

const store = createTripNoteStore(dbPath);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    const MAX_BYTES = 16 * 1024 * 1024;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, urlPathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build not found. Run "npm run build" first.');
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(urlPathname);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  let filePath = path.resolve(DIST_DIR, relativePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const relFromDist = path.relative(DIST_DIR, filePath);
  const cacheControl =
    relFromDist === 'index.html'
      ? 'no-cache'
      : relFromDist.startsWith('assets' + path.sep)
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  try {
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, storage: 'sqlite', dbPath: store.dbPath });
    }

    if (pathname === '/api/state' && method === 'GET') {
      return sendJson(res, 200, store.getState());
    }

    if (pathname === '/api/state' && (method === 'PUT' || method === 'POST')) {
      const body = await readJsonBody(req);
      if (!body || !Array.isArray(body.trips)) {
        return sendJson(res, 400, { error: 'Invalid TripNote state payload' });
      }
      return sendJson(res, 200, store.replaceState(body));
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Not Found' });
    }

    if (serveStatic && (method === 'GET' || method === 'HEAD')) {
      return serveStaticFile(res, pathname);
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    console.error('[TripNote API Error]', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal Server Error' });
  }
});

server.listen(port, host, () => {
  console.log(`TripNote SQLite server listening on http://${host}:${port} (db: ${store.dbPath})`);
});

function shutdown() {
  server.close(() => {
    store.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
