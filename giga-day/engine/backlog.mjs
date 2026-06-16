// Backlog — the task model and the scoring that decides "highest impact first".
// A task can be pushed from any source (dashboard, code, logs, files, tests).
// Score is ICE-with-effort, then weighted by source urgency and stage-fit so the
// queue surfaces the right work for where a project actually is.

import { id, clamp } from './util.mjs';

export const TASK_KINDS = ['feature', 'bug', 'chore', 'research', 'launch', 'idea'];
export const TASK_STATUSES = ['open', 'in-progress', 'done', 'blocked'];

const KIND_DEFAULTS = {
  bug: { impact: 4, effort: 2, stage: 'iterate', blocker: true },
  research: { impact: 3, effort: 2, stage: 'design' },
  feature: { impact: 3, effort: 3, stage: 'iterate' },
  launch: { impact: 4, effort: 3, stage: 'launch' },
  chore: { impact: 2, effort: 2, stage: 'iterate' },
  idea: { impact: 2, effort: 3, stage: 'design' },
};

const SOURCE_WEIGHT = { test: 1.35, log: 1.25, code: 1.1, file: 1.0, manual: 1.0, gig: 1.0 };

/** Normalize any partial input into a full task record. */
export function normalizeTask(input = {}) {
  const kind = TASK_KINDS.includes(input.kind) ? input.kind : 'feature';
  const d = KIND_DEFAULTS[kind] || KIND_DEFAULTS.feature;
  const title = String(input.title || '').trim();
  if (!title) throw new Error('A task needs a title.');
  return {
    id: input.id || id('task'),
    projectId: input.projectId || null,
    title,
    detail: String(input.detail || '').trim(),
    source: input.source || 'manual',
    kind,
    stage: input.stage || d.stage,
    impact: clamp(Number(input.impact ?? d.impact), 1, 5),
    effort: clamp(Number(input.effort ?? d.effort), 1, 5),
    confidence: clamp(Number(input.confidence ?? 0.7), 0.05, 1),
    blocker: input.blocker ?? d.blocker ?? false,
    status: TASK_STATUSES.includes(input.status) ? input.status : 'open',
    location: input.location || null,
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

/**
 * Score a task 0..100. Optionally pass the owning project so stage-fit applies:
 * current-stage work is boosted, future-stage work is damped, lingering past-stage
 * debt gets a small nudge so it doesn't rot.
 */
export function scoreTask(task, project = null) {
  // ICE-with-effort: value per unit of effort.
  const base = (task.impact * task.confidence) / task.effort; // ~0.02 .. 5
  let score = clamp((base / 5) * 100, 1, 100);

  score *= SOURCE_WEIGHT[task.source] || 1;
  if (task.blocker || task.kind === 'bug') score *= 1.2;

  if (project && project.stage) {
    const order = ['design', 'iterate', 'package', 'validate', 'launch', 'beyond'];
    const pi = order.indexOf(project.stage);
    const ti = order.indexOf(task.stage);
    if (ti === pi) score *= 1.15; // do current-stage work first
    else if (ti > pi) score *= 0.7; // not time for that yet
    else if (ti < pi) score *= 1.08; // unfinished debt from an earlier stage
  }

  // Done/blocked sink to the bottom but keep a stable number.
  if (task.status === 'done') score = 0;
  if (task.status === 'blocked') score *= 0.4;

  return Math.round(clamp(score, 0, 100));
}

/** Order tasks highest-impact first (with the project for stage-fit). */
export function orderTasks(tasks, project = null) {
  return tasks
    .map((t) => ({ ...t, score: scoreTask(t, project) }))
    .sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt));
}

/** Stable key to avoid re-adding the same scanned item on every re-scan. */
export function dedupKey(task) {
  return [task.projectId, task.source, task.location || '', task.title.toLowerCase().slice(0, 80)].join('|');
}

/** Merge fresh drafts into an existing list, skipping ones already present. */
export function mergeTasks(existing, drafts) {
  const seen = new Set(existing.map(dedupKey));
  const added = [];
  for (const draft of drafts) {
    const t = normalizeTask(draft);
    const k = dedupKey(t);
    if (seen.has(k)) continue;
    seen.add(k);
    added.push(t);
  }
  return { added, all: existing.concat(added) };
}
