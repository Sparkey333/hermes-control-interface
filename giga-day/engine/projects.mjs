// Projects — the registry and the project-level priority scoring that puts
// "top projects first". Projects are seeded from the ecosystem map, from forged
// gigs, and from the two local repos (so the code scanner has real targets), then
// overlaid with any manual edits (pins, stage, iterations, flags) the user makes.

import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { computeReadiness, gateStatus } from './pipeline.mjs';
import { scoreTask } from './backlog.mjs';
import { clamp, titleize } from './util.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dir, '..', '..'); // hermes-control-interface/
const GIGA_DIR = join(__dir, '..'); // giga-day/

const FIT_IMPACT = { perfect: 5, 'candidate-NEXT': 5, 'candidate-RIKU': 4, strong: 4, sibling: 3, adjacent: 3 };

const STAGE_LEVERAGE = { design: 0.3, iterate: 0.55, package: 0.9, validate: 0.95, launch: 1.0, beyond: 0.6 };

/** Default lifecycle flags (all false unless noted). */
function flags(overrides = {}) {
  return {
    conceptLocked: false, researchDone: false, designDrafted: false,
    packagingStarted: false, softLaunched: false, testingStarted: false, surveySent: false,
    testingComplete: false, surveyComplete: false, broadLaunch: false,
    ...overrides,
  };
}

/**
 * Build the seed project list. Idempotent ids let this run repeatedly without
 * duplicating. Manual edits are merged on top by the caller (see mergeProjects).
 */
export function deriveSeedProjects(ecosystem, gigs = []) {
  const out = [];

  // The two local repos — real scan targets.
  out.push({
    id: 'proj_local_giga-day', name: 'Giga-Day', repo: 'giga-day', source: 'local',
    origin: 'this app', impact: 5, pin: null, stage: 'iterate', iterations: 1,
    flags: flags({ conceptLocked: true, researchDone: true, designDrafted: true }),
    scanPath: GIGA_DIR, createdAt: new Date().toISOString(),
  });
  out.push({
    id: 'proj_local_hci', name: 'Hermes Control Interface', repo: 'hermes-control-interface', source: 'local',
    origin: 'control plane', impact: 4, pin: null, stage: 'package', iterations: 7,
    flags: flags({ conceptLocked: true, researchDone: true, designDrafted: true, packagingStarted: true, softLaunched: true, testingStarted: true }),
    scanPath: REPO_ROOT, createdAt: new Date().toISOString(),
  });

  // Ecosystem repos — already built, so they sit in 'iterate' with design done.
  for (const link of ecosystem.links || []) {
    out.push({
      id: `proj_eco_${link.repo}`, name: titleize(link.repo), repo: link.repo, source: 'ecosystem',
      origin: `${link.stage} · ${link.fit}`, impact: FIT_IMPACT[link.fit] || 3, pin: null,
      stage: 'iterate', iterations: 0,
      flags: flags({ conceptLocked: true, researchDone: true, designDrafted: true }),
      scanPath: null, createdAt: new Date().toISOString(),
    });
  }

  // Forged gigs — fresh concepts; Giga-Day already researched them.
  for (const g of gigs) {
    out.push({
      id: `proj_gig_${g.id}`, name: g.name || g.title, repo: null, source: 'gig',
      origin: `gig · ${g.selectedVehicle || 'exploring'}`, impact: g.selectedVehicle ? 4 : 3, pin: null,
      stage: 'design', iterations: 0,
      flags: flags({ conceptLocked: true, researchDone: true, designDrafted: !!g.selectedVehicle }),
      scanPath: null, gigId: g.id, createdAt: g.createdAt || new Date().toISOString(),
    });
  }

  return out;
}

/** The full resolved project list: seeds (ecosystem + gigs + local) under any
 *  persisted user edits. Pure — the server passes in the ecosystem + store. */
export function resolveProjects(ecosystem, gigs = [], persisted = []) {
  return mergeProjects(deriveSeedProjects(ecosystem, gigs), persisted);
}

/** Merge persisted (user-edited) projects over freshly derived seeds, by id. */
export function mergeProjects(seeds, persisted = []) {
  const byId = new Map(seeds.map((p) => [p.id, p]));
  for (const p of persisted) {
    byId.set(p.id, { ...(byId.get(p.id) || {}), ...p, flags: { ...flags(), ...(byId.get(p.id)?.flags || {}), ...(p.flags || {}) } });
  }
  return [...byId.values()];
}

/** Per-project derived stats from its tasks. */
export function projectStats(project, tasks = []) {
  const mine = tasks.filter((t) => t.projectId === project.id);
  const open = mine.filter((t) => t.status === 'open' || t.status === 'in-progress');
  const blockers = mine.filter((t) => t.status !== 'done' && (t.kind === 'bug' || t.blocker));
  const readiness = computeReadiness(project, mine);
  const gate = gateStatus(project, mine);
  const topTaskScore = open.length ? Math.max(...open.map((t) => scoreTask(t, project))) : 0;
  return { total: mine.length, open: open.length, blockers: blockers.length, readiness, gate, topTaskScore };
}

/**
 * Project priority score 0..100. Blends strategic impact, momentum (clear
 * next work), stage leverage (near a value gate = push harder), and readiness.
 */
export function scoreProject(project, tasks = []) {
  const s = projectStats(project, tasks);
  const impactC = (project.impact / 5) * 40;
  const momentumC = clamp(s.open * 4, 0, 20) * (s.topTaskScore / 100 || 0.4);
  const leverageC = (STAGE_LEVERAGE[project.stage] ?? 0.5) * 25;
  const readinessC = (s.readiness / 100) * 10;
  const blockerPenalty = Math.min(s.blockers * 3, 15); // bugs drag a project's standing
  const score = clamp(impactC + momentumC + leverageC + readinessC - blockerPenalty, 0, 100);
  return { score: Math.round(score), stats: s };
}

/**
 * Rank projects: pinned first (by pin ascending), then by score descending.
 * Returns each project annotated with {score, stats}.
 */
export function rankProjects(projects, tasks = []) {
  const scored = projects.map((p) => {
    const { score, stats } = scoreProject(p, tasks);
    return { ...p, score, stats };
  });
  return scored.sort((a, b) => {
    const ap = a.pin ?? Infinity;
    const bp = b.pin ?? Infinity;
    if (ap !== bp) return ap - bp;
    return b.score - a.score || (a.name || '').localeCompare(b.name || '');
  });
}
