// Giga-Day — zero-dependency Node server.
// Serves the dashboard SPA and a small JSON API over the forge engine.
// No external deps: runs anywhere Node 20+ is present, no install step.

import http from 'node:http';
import { readFile, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';

import { makeGig, explore, commit, forge } from './engine/forge.mjs';
import { loadEcosystem } from './engine/handoff.mjs';
import { resolveProjects, rankProjects } from './engine/projects.mjs';
import { buildBoard } from './engine/momentum.mjs';
import { normalizeTask, mergeTasks } from './engine/backlog.mjs';
import { scanCode, scanPlanFiles, scanLog } from './engine/sources.mjs';
import { advance, gateStatus, computeReadiness, MIN_ITERATIONS } from './engine/pipeline.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(__dir, 'public');
const DATA_DIR = join(__dir, 'data');
const STORE = join(DATA_DIR, 'store.json');

const PORT = Number(process.env.GIGA_DAY_PORT || 4173);
const HOST = process.env.GIGA_DAY_HOST || '127.0.0.1';

// ---- tiny JSON store --------------------------------------------------------
const EMPTY_DB = { gigs: [], outbox: [], projects: [], tasks: [] };
function ensureStore() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  if (!existsSync(STORE)) writeFileSync(STORE, JSON.stringify(EMPTY_DB, null, 2));
}
function load() {
  ensureStore();
  try {
    return { ...EMPTY_DB, ...JSON.parse(readFileSync(STORE, 'utf8')) };
  } catch {
    return { ...EMPTY_DB };
  }
}
function save(db) {
  ensureStore();
  writeFileSync(STORE, JSON.stringify(db, null, 2));
}

// Resolved project list: ecosystem + gigs + local seeds, under persisted edits.
function resolved(db) {
  return resolveProjects(loadEcosystem(), db.gigs, db.projects);
}
// Upsert a persisted override record for a project id (partial patch).
function patchProject(db, pid, patch) {
  let rec = db.projects.find((p) => p.id === pid);
  if (!rec) { rec = { id: pid }; db.projects.push(rec); }
  if (patch.flags) rec.flags = { ...(rec.flags || {}), ...patch.flags };
  for (const [k, v] of Object.entries(patch)) { if (k !== 'flags') rec[k] = v; }
  return rec;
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

  // ===== Momentum: prioritized cross-project backlog + maturity pipeline =====

  // The full board: ranked projects, the project-major queue, highest-impact lens,
  // next agent work-orders, and stats. This is what the NEXT app reads.
  if (req.method === 'GET' && path === '/api/momentum') {
    const db = load();
    const n = Math.max(1, Math.min(20, Number(q.workOrders || 5)));
    return sendJson(res, 200, buildBoard({ projects: resolved(db), tasks: db.tasks }, { workOrderCount: n }));
  }

  // Just the agent feed — top N work-orders to keep agents spawning.
  if (req.method === 'GET' && path === '/api/next') {
    const db = load();
    const n = Math.max(1, Math.min(20, Number(q.n || 5)));
    const board = buildBoard({ projects: resolved(db), tasks: db.tasks }, { workOrderCount: n });
    return sendJson(res, 200, { workOrders: board.nextWorkOrders, topProject: board.stats.topProject });
  }

  if (req.method === 'GET' && path === '/api/projects') {
    const db = load();
    return sendJson(res, 200, { projects: rankProjects(resolved(db), db.tasks) });
  }

  // Manually push a new project.
  if (req.method === 'POST' && path === '/api/projects') {
    const body = await readBody(req);
    if (!body.name) return sendJson(res, 400, { error: 'name is required' });
    const db = load();
    const pid = 'proj_manual_' + Date.now().toString(36);
    db.projects.push({
      id: pid, name: String(body.name).trim(), source: 'manual', repo: body.repo || null,
      impact: Math.max(1, Math.min(5, Number(body.impact || 3))), pin: body.pin ?? null,
      stage: body.stage || 'design', iterations: 0, scanPath: body.scanPath || null,
      flags: body.flags || {}, createdAt: new Date().toISOString(),
    });
    save(db);
    return sendJson(res, 201, { project: db.projects.find((p) => p.id === pid) });
  }

  // /api/projects/:id and sub-actions
  const pm = path.match(/^\/api\/projects\/([^/]+)(\/[a-z]+)?$/);
  if (pm) {
    const pid = decodeURIComponent(pm[1]);
    const sub = pm[2];
    const db = load();
    const proj = resolved(db).find((p) => p.id === pid);
    if (!proj) return sendJson(res, 404, { error: 'project not found' });

    if (req.method === 'PATCH' && !sub) {
      const body = await readBody(req);
      const allowed = ['pin', 'impact', 'stage', 'iterations', 'flags', 'name'];
      const patch = Object.fromEntries(Object.entries(body).filter(([k]) => allowed.includes(k)));
      patchProject(db, pid, patch);
      save(db);
      const updated = resolved(db).find((p) => p.id === pid);
      return sendJson(res, 200, { project: updated, readiness: computeReadiness(updated, db.tasks.filter((t) => t.projectId === pid)) });
    }

    // Log a review/iteration cycle.
    if (req.method === 'POST' && sub === '/iterate') {
      const rec = patchProject(db, pid, { iterations: (proj.iterations || 0) + 1 });
      save(db);
      const mine = db.tasks.filter((t) => t.projectId === pid);
      return sendJson(res, 200, { iterations: rec.iterations, minIterations: MIN_ITERATIONS, gate: gateStatus({ ...proj, iterations: rec.iterations }, mine) });
    }

    // Toggle a lifecycle flag.
    if (req.method === 'POST' && sub === '/flag') {
      const body = await readBody(req);
      if (!body.flag) return sendJson(res, 400, { error: 'flag is required' });
      patchProject(db, pid, { flags: { [body.flag]: body.value !== false } });
      save(db);
      const updated = resolved(db).find((p) => p.id === pid);
      const mine = db.tasks.filter((t) => t.projectId === pid);
      return sendJson(res, 200, { project: updated, readiness: computeReadiness(updated, mine), gate: gateStatus(updated, mine) });
    }

    // Attempt to advance the maturity stage (respects gates).
    if (req.method === 'POST' && sub === '/advance') {
      const mine = db.tasks.filter((t) => t.projectId === pid);
      const result = advance(proj, mine);
      if (result.ok) { patchProject(db, pid, { stage: result.stage }); save(db); }
      return sendJson(res, result.ok ? 200 : 409, result);
    }

    // Scan a source (code/file/log) and merge the resulting tasks.
    if (req.method === 'POST' && sub === '/scan') {
      const body = await readBody(req);
      const source = body.source || 'code';
      let drafts = [];
      if (source === 'code') drafts = scanCode(body.path || proj.scanPath, pid);
      else if (source === 'file') drafts = scanPlanFiles(body.path || proj.scanPath, pid);
      else if (source === 'log') drafts = scanLog(body.text || '', pid);
      else return sendJson(res, 400, { error: 'source must be code, file, or log' });
      const { added, all } = mergeTasks(db.tasks, drafts);
      db.tasks = all;
      save(db);
      return sendJson(res, 200, { scanned: drafts.length, added: added.length, tasks: added, scannable: !!proj.scanPath });
    }
  }

  // ===== Tasks =====
  if (req.method === 'GET' && path === '/api/tasks') {
    const db = load();
    const list = q.project ? db.tasks.filter((t) => t.projectId === q.project) : db.tasks;
    return sendJson(res, 200, { tasks: list });
  }
  if (req.method === 'POST' && path === '/api/tasks') {
    const body = await readBody(req);
    if (!body.projectId) return sendJson(res, 400, { error: 'projectId is required' });
    const db = load();
    const task = normalizeTask({ ...body, source: body.source || 'manual' });
    db.tasks.push(task);
    save(db);
    return sendJson(res, 201, { task });
  }
  const tm = path.match(/^\/api\/tasks\/([^/]+)$/);
  if (tm && req.method === 'PATCH') {
    const tid = decodeURIComponent(tm[1]);
    const db = load();
    const task = db.tasks.find((t) => t.id === tid);
    if (!task) return sendJson(res, 404, { error: 'task not found' });
    const body = await readBody(req);
    for (const k of ['status', 'impact', 'effort', 'confidence', 'kind', 'stage', 'title', 'blocker']) {
      if (body[k] !== undefined) task[k] = body[k];
    }
    save(db);
    return sendJson(res, 200, { task });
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
