import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { STAGES, MIN_ITERATIONS, computeReadiness, gateStatus, advance, countBlockers } from '../engine/pipeline.mjs';
import { normalizeTask, scoreTask, orderTasks, mergeTasks, dedupKey } from '../engine/backlog.mjs';
import { scanCode, scanPlanFiles, scanLog } from '../engine/sources.mjs';
import { deriveSeedProjects, resolveProjects, rankProjects, scoreProject } from '../engine/projects.mjs';
import { buildBoard, workOrder } from '../engine/momentum.mjs';
import { loadEcosystem } from '../engine/handoff.mjs';

const ecosystem = loadEcosystem();

// ---- pipeline ----------------------------------------------------------------
test('pipeline stages are ordered and span 0..100', () => {
  assert.equal(STAGES[0].key, 'design');
  assert.equal(STAGES[STAGES.length - 1].key, 'beyond');
  assert.equal(STAGES[0].range[0], 0);
  assert.equal(STAGES[STAGES.length - 1].range[1], 100);
});

test('readiness rises as gates are met', () => {
  const empty = { stage: 'design', flags: {} };
  const partial = { stage: 'design', flags: { conceptLocked: true, researchDone: true, designDrafted: true } };
  assert.ok(computeReadiness(empty) < computeReadiness(partial));
  assert.ok(computeReadiness(partial) <= 40); // top of the design band
});

test('iterate stage cannot advance without >=7 iterations', () => {
  const p = { stage: 'iterate', iterations: 3, flags: {} };
  const r = advance(p, []);
  assert.equal(r.ok, false);
  assert.match(r.reason, /iteration/i);
  const p2 = { stage: 'iterate', iterations: MIN_ITERATIONS, flags: {} };
  assert.equal(advance(p2, []).ok, true);
});

test('open bugs block the iterate gate', () => {
  const p = { stage: 'iterate', iterations: 9, flags: {} };
  const tasks = [normalizeTask({ title: 'crash on save', kind: 'bug', status: 'open' })];
  assert.equal(countBlockers(tasks), 1);
  assert.equal(advance(p, tasks).ok, false);
  const gs = gateStatus(p, tasks);
  assert.ok(gs.blockers.some((b) => /blocker/i.test(b.label)));
});

// ---- backlog -----------------------------------------------------------------
test('normalizeTask requires a title and applies kind defaults', () => {
  assert.throws(() => normalizeTask({}), /title/);
  const bug = normalizeTask({ title: 'x', kind: 'bug' });
  assert.equal(bug.blocker, true);
  assert.equal(bug.stage, 'iterate');
});

test('scoreTask ranks blockers and high-impact above low-impact chores', () => {
  const bug = normalizeTask({ title: 'b', kind: 'bug', impact: 5, effort: 1 });
  const chore = normalizeTask({ title: 'c', kind: 'chore', impact: 1, effort: 5 });
  assert.ok(scoreTask(bug) > scoreTask(chore));
  assert.equal(scoreTask(normalizeTask({ title: 'd', status: 'done' })), 0);
});

test('stage-fit boosts current-stage work and damps future-stage work', () => {
  const project = { stage: 'design' };
  const designTask = normalizeTask({ title: 'design it', kind: 'research', impact: 3, effort: 3 });
  const launchTask = normalizeTask({ title: 'launch it', kind: 'launch', impact: 3, effort: 3 });
  assert.ok(scoreTask(designTask, project) > scoreTask(launchTask, project));
});

test('mergeTasks dedups by source+location+title', () => {
  const existing = [normalizeTask({ title: 'TODO: a', source: 'code', location: 'x.js:1' })];
  const { added, all } = mergeTasks(existing, [
    { title: 'TODO: a', source: 'code', location: 'x.js:1' }, // dup
    { title: 'TODO: b', source: 'code', location: 'x.js:2' }, // new
  ]);
  assert.equal(added.length, 1);
  assert.equal(all.length, 2);
});

// ---- sources -----------------------------------------------------------------
test('scanCode + scanPlanFiles + scanLog extract tasks from real inputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gd-scan-'));
  mkdirSync(join(dir, 'sub'));
  writeFileSync(join(dir, 'sub', 'a.js'), 'const x = 1; // TODO: wire the thing\nfunction f(){} // FIXME broken edge case\n');
  writeFileSync(join(dir, 'plan.md'), '# Plan\n- [ ] ship the landing page\n- [x] already done\n- [ ] write the survey\n');

  const code = scanCode(dir, 'p1');
  assert.ok(code.length >= 2);
  assert.ok(code.some((t) => /wire the thing/.test(t.title) && t.kind === 'feature'));
  assert.ok(code.some((t) => t.kind === 'bug' && t.blocker)); // FIXME

  const files = scanPlanFiles(dir, 'p1');
  assert.equal(files.length, 2); // two unchecked boxes, the [x] is skipped
  assert.ok(files.every((t) => t.source === 'file'));

  const logs = scanLog('all good\nERROR: db connection refused\nWARN low disk\nERROR: db connection refused\n', 'p1');
  assert.equal(logs.length, 2); // dup ERROR collapsed
  assert.ok(logs.some((t) => t.kind === 'bug'));
});

// ---- projects ----------------------------------------------------------------
test('seed projects include local repos, ecosystem repos, and gigs', () => {
  const gigs = [{ id: 'g1', title: 'fishing tool', name: 'Fishing Tool', createdAt: new Date().toISOString() }];
  const seeds = deriveSeedProjects(ecosystem, gigs);
  assert.ok(seeds.some((p) => p.id === 'proj_local_giga-day'));
  assert.ok(seeds.some((p) => p.source === 'ecosystem'));
  assert.ok(seeds.some((p) => p.id === 'proj_gig_g1'));
});

test('persisted edits override seeds; pinned projects rank first', () => {
  const projects = resolveProjects(ecosystem, [], [{ id: 'proj_eco_Merchantz', pin: 1, impact: 5 }]);
  const merch = projects.find((p) => p.id === 'proj_eco_Merchantz');
  assert.equal(merch.pin, 1);
  const ranked = rankProjects(projects, []);
  assert.equal(ranked[0].id, 'proj_eco_Merchantz'); // pin 1 wins outright
  assert.ok(ranked.every((p) => p.score >= 0 && p.score <= 100));
});

test('scoreProject is bounded and penalizes open blockers', () => {
  const p = { id: 'x', name: 'X', impact: 4, stage: 'iterate', iterations: 0, flags: {} };
  const clean = scoreProject(p, []);
  const withBug = scoreProject(p, [normalizeTask({ projectId: 'x', title: 'bug', kind: 'bug', status: 'open' })]);
  assert.ok(withBug.score <= clean.score);
  assert.ok(clean.score >= 0 && clean.score <= 100);
});

// ---- momentum ----------------------------------------------------------------
test('buildBoard orders the queue project-major (top project first)', () => {
  const projects = resolveProjects(ecosystem, [], [
    { id: 'proj_local_giga-day', pin: 1 },
    { id: 'proj_local_hci', pin: 2 },
  ]);
  const tasks = [
    normalizeTask({ projectId: 'proj_local_hci', title: 'hci task', kind: 'feature' }),
    normalizeTask({ projectId: 'proj_local_giga-day', title: 'giga task', kind: 'feature' }),
  ];
  const board = buildBoard({ projects, tasks });
  assert.equal(board.rankedProjects[0].id, 'proj_local_giga-day');
  // First queue item must belong to the top-ranked project.
  assert.equal(board.queue[0].projectId, 'proj_local_giga-day');
  assert.ok(board.stats.projects > 0);
  assert.ok(board.nextWorkOrders.length >= 1);
  assert.ok(board.nextWorkOrders[0].prompt.includes('autonomous build agent'));
});

test('workOrder embeds project, stage, and a definition of done', () => {
  const wo = workOrder(
    { ...normalizeTask({ title: 'do it', projectId: 'x' }), score: 80, projectRank: 1 },
    { name: 'X', stage: 'iterate', stats: { readiness: 60 } },
  );
  assert.match(wo.prompt, /PROJECT: X/);
  assert.match(wo.prompt, /Definition of done/);
});
