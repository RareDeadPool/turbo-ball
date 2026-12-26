import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachMultiplayerWS } from './attachMultiplayerWS.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function cacheControlFor(urlPath, ext) {
  if (ext === '.html') return 'no-cache';
  if (/^\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|mjs|css|wasm)$/.test(urlPath)) {
    return 'public, max-age=31536000, immutable';
  }
  if (urlPath.startsWith('/models/') || urlPath.startsWith('/draco/') || urlPath.startsWith('/assets/ui/')) {
    return 'public, max-age=86400';
  }
  return 'public, max-age=3600';
}

function sendJson(res, status, payload, isHead = false) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(isHead ? undefined : body);
}

let mpRef = null;

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  const isHead = method === 'HEAD';
  if (method !== 'GET' && !isHead) {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed\n');
    return;
  }

  let reqUrl;
  try {
    reqUrl = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request\n');
    return;
  }

  if (reqUrl.pathname === '/health') {
    const stats = mpRef?.manager.getPublicStats() ?? {
      online: 0,
      matches: 0,
      queues: { '1v1': 0, '2v2': 0 },
    };
    sendJson(res, 200, { ok: true, uptimeSec: Math.round(process.uptime()), ...stats }, isHead);
    return;
  }

  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(isHead ? undefined : 'TurboBall Multiplayer WebSocket server running at /ws\n');
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request\n');
    return;
  }

  const rel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^[/\\]+/, '');
  const candidate = path.resolve(DIST_DIR, rel);
  if (candidate !== DIST_DIR && !candidate.startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden\n');
    return;
  }

  let filePath = candidate;
  let exists = fs.existsSync(filePath) && fs.statSync(filePath).isFile();

  if (!exists) {
    // Only fall back to index.html for extension-less SPA routes; return real 404 for missing assets (e.g. .glb/.wasm).
    if (path.extname(decodedPath)) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(isHead ? undefined : 'Not Found\n');
      return;
    }
    filePath = path.join(DIST_DIR, 'index.html');
    exists = fs.existsSync(filePath);
    if (!exists) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(isHead ? undefined : 'Not Found\n');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': cacheControlFor(decodedPath, ext),
    'X-Content-Type-Options': 'nosniff',
  });
  if (isHead) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
  stream.pipe(res);
});

mpRef = attachMultiplayerWS(server, { path: '/ws' });

server.listen(PORT, HOST, () => {
  console.log(`[TurboBall MP] Server listening on http://${HOST}:${PORT} (WS at /ws)`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[TurboBall MP] ${signal} received, shutting down gracefully...`);
  try {
    mpRef?.close();
  } catch {}
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
