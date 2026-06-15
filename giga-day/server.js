// Giga-Day — zero-dependency Node server.
// Serves the dashboard SPA and a small JSON API over the forge engine.
// No external deps: runs anywhere Node 20+ is present, no install step.

import http from 'node:http';
import { readFile, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';

import { makeGig, explore, commit, forge } from './engine/forge.mjs';
import { loadEcosystem } from './engine/handoff.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(__dir, 'public');
const DATA_DIR = join(__dir, 'data');
const STORE = join(DATA_DIR, 'store.json');

const PORT = Number(process.env.GIGA_DAY_PORT || 4173);
const HOST = process.env.GIGA_DAY_HOST || '127.0.0.1';

// ---- tiny JSON store --------------------------------------------------------
function ensureStore() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  if (!existsSync(STORE)) writeFileSync(STORE, JSON.stringify({ gigs: [], outbox: [] }, null, 2));
}
function load() {
  ensureStore();
  try {
    return JSON.parse(readFileSync(STORE, 'utf8'));
  } catch {
    return { gigs: [], outbox: [] };
  }
}
function save(db) {
  ensureStore();
  writeFileSync(STORE, JSON.stringify(db, null, 2));
}

// ---- helpers ----------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) { reject(new Error('payload too large')); req.destroy(); return; }
      data += c;
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(new Error('invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/') rel = '/index.html';
  const full = normalize(join(PUBLIC, rel));
  if (!full.startsWith(PUBLIC)) { // path traversal guard
    res.writeHead(403); res.end('Forbidden'); return;
  }
  readFile(full, (err, buf) => {
    if (err) {
      // SPA fallback to index for unknown non-asset routes.
      if (!extname(full)) {
        readFile(join(PUBLIC, 'index.html'), (e2, html) => {
          if (e2) { res.writeHead(404); res.end('Not found'); return; }
          res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(html);
        });
        return;
      }
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(full)] || 'application/octet-stream' });
    res.end(buf);
  });
}

// ---- API --------------------------------------------------------------------
async function api(req, res, url) {
  const path = url.split('?')[0];
  const q = Object.fromEntries(new URLSearchParams(url.split('?')[1] || ''));

  if (req.method === 'GET' && path === '/api/health') {
    return sendJson(res, 200, { ok: true, app: 'Giga-Day', version: '0.1.0', time: new Date().toISOString() });
  }

  if (req.method === 'GET' && path === '/api/ecosystem') {
    return sendJson(res, 200, loadEcosystem());
  }

  if (req.method === 'GET' && path === '/api/gigs') {
    const db = load();
    return sendJson(res, 200, { gigs: db.gigs });
  }

  if (req.method === 'GET' && path === '/api/outbox') {
    const db = load();
    return sendJson(res, 200, { outbox: db.outbox });
  }

  // Create a gig and immediately explore it.
  if (req.method === 'POST' && path === '/api/gigs') {
    const body = await readBody(req);
    const gig = makeGig(body);
    const result = explore(gig, body.depth || 'loose');
    const db = load();
    db.gigs.unshift(gig);
    save(db);
    return sendJson(res, 201, result);
  }

  // /api/gigs/:id ...
  const m = path.match(/^\/api\/gigs\/([^/]+)(\/[a-z]+)?$/);
  if (m) {
    const gid = m[1];
    const sub = m[2];
    const db = load();
    const gig = db.gigs.find((g) => g.id === gid);
    if (!gig) return sendJson(res, 404, { error: 'gig not found' });

    if (req.method === 'GET' && !sub) {
      return sendJson(res, 200, explore(gig, q.depth || 'loose'));
    }
    if (req.method === 'POST' && sub === '/explore') {
      const body = await readBody(req);
      return sendJson(res, 200, explore(gig, body.depth || q.depth || 'loose'));
    }
    if (req.method === 'POST' && sub === '/commit') {
      const body = await readBody(req);
      const vehicle = body.vehicle;
      if (!vehicle) return sendJson(res, 400, { error: 'vehicle is required' });
      const result = commit(gig, vehicle, body.depth || 'deep');
      // Persist selection + queue intents into the outbox.
      gig.selectedVehicle = vehicle;
      gig.committedAt = new Date().toISOString();
      db.outbox.unshift(...result.intents.map((i) => ({ ...i, gigTitle: gig.title, createdAt: new Date().toISOString() })));
      save(db);
      return sendJson(res, 200, result);
    }
  }

  // One-shot forge (does not require pre-creating the gig). Auto-commits to the
  // recommended vehicle and queues its intents (gate-requests stay unapproved).
  if (req.method === 'POST' && path === '/api/forge') {
    const body = await readBody(req);
    const result = forge(body, { depth: body.depth || 'loose', vehicle: body.vehicle });
    const stored = result.committed.gig; // carries selectedVehicle
    const db = load();
    if (!db.gigs.find((g) => g.id === stored.id)) db.gigs.unshift(stored);
    db.outbox.unshift(...result.committed.intents.map((i) => ({ ...i, gigTitle: stored.title, createdAt: new Date().toISOString() })));
    save(db);
    return sendJson(res, 200, result);
  }

  return sendJson(res, 404, { error: 'unknown endpoint', path });
}

// ---- server -----------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = req.url || '/';
  try {
    if (url.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url);
  } catch (err) {
    sendJson(res, err.message === 'invalid JSON body' ? 400 : 500, { error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  ensureStore();
  // eslint-disable-next-line no-console
  console.log(`\n  ☀️  Giga-Day running at http://${HOST}:${PORT}\n     Turn a Gig into a money-making thing — in a day.\n`);
});
