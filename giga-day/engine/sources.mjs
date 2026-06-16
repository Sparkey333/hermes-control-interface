// Sources — adapters that let TODO items be *pushed from anywhere*:
//   - code  : scan a project's files for TODO/FIXME/HACK/XXX/BUG markers
//   - file  : scan markdown/plan files for unchecked "- [ ]" checklist items
//   - log   : scan log text for ERROR/WARN/FAIL/Exception lines
//   - manual/dashboard : handled by backlog.normalizeTask
// Each returns task *drafts*; the store dedups them on merge so re-scans are safe.

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const CODE_EXT = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.go', '.rs', '.java', '.rb', '.swift', '.c', '.h', '.cpp', '.css', '.html', '.sh', '.yaml', '.yml']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', 'out', 'vendor', 'data']);
// Require a comment opener (// /* * # <!-- --) before the marker so we match real
// annotations, not the word appearing inside a regex literal or string/identifier.
const MARKER_RE = /(?:\/\/+|\/\*+|^\s*\*|#+|<!--|--)\s*@?\s*(TODO|FIXME|HACK|XXX|BUG)\b[:\-\s]*(.*)$/;
const MARKER_KIND = { TODO: 'feature', FIXME: 'bug', BUG: 'bug', HACK: 'chore', XXX: 'chore' };
const MARKER_IMPACT = { TODO: 3, FIXME: 4, BUG: 4, HACK: 3, XXX: 3 };

const MAX_FILES = 1500;
const MAX_MARKERS = 250;

function listFiles(dir) {
  const files = [];
  const walk = (d) => {
    if (files.length > MAX_FILES) return;
    let entries;
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('.') && e.name !== '.github') continue;
      const full = join(d, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full); }
      else if (e.isFile()) files.push(full);
      if (files.length > MAX_FILES) return;
    }
  };
  walk(dir);
  return files;
}

function cleanTitle(s) {
  return s.replace(/\*\/\s*$/, '').replace(/-->\s*$/, '').replace(/["'`]+$/, '').trim().slice(0, 120);
}

// A NUL byte means the file is not text; written as a regex escape to keep
// this source clean ASCII.
const isBinary = (text) => /\x00/.test(text);

/** Scan a directory tree for code markers -> task drafts. */
export function scanCode(dir, projectId) {
  if (!dir || !existsSync(dir)) return [];
  const drafts = [];
  for (const file of listFiles(dir)) {
    if (!CODE_EXT.has(extname(file))) continue;
    let size = 0;
    try { size = statSync(file).size; } catch { continue; }
    if (size > 600000) continue; // skip huge/minified files
    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    if (isBinary(text)) continue;
    const rel = relative(dir, file);
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = MARKER_RE.exec(lines[i]);
      if (!m) continue;
      const marker = m[1].toUpperCase();
      const rest = cleanTitle(m[2] || '');
      drafts.push({
        projectId,
        title: rest ? `${marker}: ${rest}` : `${marker} in ${rel}:${i + 1}`,
        source: 'code',
        kind: MARKER_KIND[marker] || 'chore',
        impact: MARKER_IMPACT[marker] || 3,
        stage: 'iterate',
        blocker: marker === 'BUG' || marker === 'FIXME',
        location: `${rel}:${i + 1}`,
      });
      if (drafts.length >= MAX_MARKERS) return drafts;
    }
  }
  return drafts;
}

/** Scan markdown/plan files for unchecked checklist items -> task drafts. */
export function scanPlanFiles(dir, projectId) {
  if (!dir || !existsSync(dir)) return [];
  const drafts = [];
  for (const file of listFiles(dir)) {
    if (extname(file) !== '.md') continue;
    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    const rel = relative(dir, file);
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const box = /^\s*[-*]\s*\[ \]\s+(.*)$/.exec(lines[i]); // "- [ ] do the thing"
      if (!box) continue;
      const title = cleanTitle(box[1]);
      if (!title) continue;
      drafts.push({
        projectId, title, source: 'file', kind: 'feature', stage: 'iterate',
        impact: 3, location: `${rel}:${i + 1}`,
      });
      if (drafts.length >= MAX_MARKERS) return drafts;
    }
  }
  return drafts;
}

/** Scan raw log text for error/warn lines -> task drafts (deduped by message). */
export function scanLog(text, projectId) {
  if (!text) return [];
  const drafts = [];
  const seen = new Set();
  const lines = String(text).split('\n');
  for (const line of lines) {
    const m = /\b(ERROR|FATAL|FAIL(?:ED)?|EXCEPTION|UNHANDLED|WARN(?:ING)?)\b[:\-\s]*(.*)$/i.exec(line);
    if (!m) continue;
    const level = m[1].toUpperCase();
    const msg = cleanTitle(m[2] || line);
    if (!msg) continue;
    const key = msg.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    const isErr = /^(ERROR|FATAL|FAIL|EXCEPTION|UNHANDLED)/.test(level);
    drafts.push({
      projectId, title: `${level}: ${msg}`, source: 'log',
      kind: isErr ? 'bug' : 'chore', stage: 'iterate',
      impact: isErr ? 4 : 2, blocker: isErr,
    });
    if (drafts.length >= MAX_MARKERS) return drafts;
  }
  return drafts;
}

/** Convenience: scan a project's local path for both code + plan markers. */
export function scanProject(project) {
  if (!project || !project.scanPath) return [];
  return [...scanCode(project.scanPath, project.id), ...scanPlanFiles(project.scanPath, project.id)];
}
