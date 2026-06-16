// Pipeline — the maturity lifecycle every project climbs.
// Design → Iterate (>=7 review loops) → Package (85%) → Validate (95%) →
// Broad Launch (95->100%) → Success & Beyond. Each stage has gates; a project
// can't advance until its current gates pass. Readiness (0-100%) is derived,
// not typed, so the dashboard number always means something.

export const MIN_ITERATIONS = 7; // "iterate 7x or more, max for any reasonable AI"

export const STAGES = [
  {
    key: 'design', label: 'Design', icon: '✏️', range: [0, 40],
    summary: 'Lock the concept, research it, draft the design.',
    gates: ['conceptLocked', 'researchDone', 'designDrafted'],
  },
  {
    key: 'iterate', label: 'Iterate', icon: '🔁', range: [40, 85],
    summary: `Design → review → improve, looped ${MIN_ITERATIONS}× or more. No open blockers.`,
    gates: ['iterations', 'noBlockers'],
  },
  {
    key: 'package', label: 'Package (85%)', icon: '📦', range: [85, 90],
    summary: 'Begin design packaging + first store/app pushes, reviews, testing, survey out.',
    gates: ['packagingStarted', 'softLaunched', 'testingStarted', 'surveySent'],
  },
  {
    key: 'validate', label: 'Validate (95%)', icon: '🔎', range: [90, 95],
    summary: 'Testing complete, survey complete, polish.',
    gates: ['testingComplete', 'surveyComplete'],
  },
  {
    key: 'launch', label: 'Broad Launch', icon: '🚀', range: [95, 100],
    summary: 'Serious, broad pushes to stores and other providers.',
    gates: ['broadLaunch'],
  },
  { key: 'beyond', label: 'Success & Beyond', icon: '🌟', range: [100, 100], summary: 'Grow, scale, carry on.', gates: [] },
];

export const STAGE_INDEX = Object.fromEntries(STAGES.map((s, i) => [s.key, i]));

/** Human-readable label + auto/manual nature for each gate criterion. */
const GATE_DEFS = {
  conceptLocked: { label: 'Concept locked', auto: false },
  researchDone: { label: 'Research done', auto: false },
  designDrafted: { label: 'Design drafted', auto: false },
  iterations: { label: `≥${MIN_ITERATIONS} review iterations`, auto: true },
  noBlockers: { label: 'No open blockers (bugs/FIXMEs)', auto: true },
  packagingStarted: { label: 'Design packaging started', auto: false },
  softLaunched: { label: 'Soft store/app push done', auto: false },
  testingStarted: { label: 'Testing started', auto: false },
  surveySent: { label: 'Survey sent', auto: false },
  testingComplete: { label: 'Testing complete', auto: false },
  surveyComplete: { label: 'Survey complete', auto: false },
  broadLaunch: { label: 'Broad multi-provider launch', auto: false },
};

/** Evaluate one gate for a project given its tasks. */
function gateOk(key, project, tasks) {
  const flags = project.flags || {};
  if (key === 'iterations') return (project.iterations || 0) >= MIN_ITERATIONS;
  if (key === 'noBlockers') return countBlockers(tasks) === 0;
  return !!flags[key];
}

export function countBlockers(tasks) {
  return tasks.filter((t) => t.status !== 'done' && (t.kind === 'bug' || t.blocker)).length;
}

/** Full gate report for the project's CURRENT stage. */
export function gateStatus(project, tasks = []) {
  const stage = STAGES[STAGE_INDEX[project.stage] ?? 0];
  const checks = stage.gates.map((g) => ({
    key: g,
    label: GATE_DEFS[g]?.label || g,
    auto: GATE_DEFS[g]?.auto || false,
    ok: gateOk(g, project, tasks),
    detail: g === 'iterations' ? `${project.iterations || 0}/${MIN_ITERATIONS}` : g === 'noBlockers' ? `${countBlockers(tasks)} open` : undefined,
  }));
  const passed = checks.filter((c) => c.ok).length;
  const total = checks.length || 1;
  return { stage: stage.key, checks, passed, total, canAdvance: passed === checks.length, blockers: checks.filter((c) => !c.ok) };
}

/** Readiness % = stage floor + (gates met within stage) × stage span. */
export function computeReadiness(project, tasks = []) {
  const idx = STAGE_INDEX[project.stage] ?? 0;
  const stage = STAGES[idx];
  const [lo, hi] = stage.range;
  if (stage.key === 'beyond') return 100;
  const { passed, total } = gateStatus(project, tasks);
  const within = total ? passed / total : 1;
  return Math.round(lo + within * (hi - lo));
}

/** Attempt to advance a project to the next stage. Returns {ok, stage, reason}. */
export function advance(project, tasks = []) {
  const idx = STAGE_INDEX[project.stage] ?? 0;
  if (idx >= STAGES.length - 1) return { ok: false, stage: project.stage, reason: 'Already at the final stage.' };
  const gs = gateStatus(project, tasks);
  if (!gs.canAdvance) {
    return { ok: false, stage: project.stage, reason: 'Blocked: ' + gs.blockers.map((b) => b.label).join(', ') };
  }
  const next = STAGES[idx + 1].key;
  return { ok: true, stage: next, reason: `Advanced to ${STAGES[idx + 1].label}.` };
}

/** The next concrete actions implied by a project's current stage (for nudges). */
export function stagePlaybook(stageKey) {
  const map = {
    design: ['Lock the one-line concept', 'Run/commission the deep research', 'Draft the core design'],
    iterate: ['Run a design→review→improve cycle', 'Close the highest-impact blocker', `Log the iteration (target ≥${MIN_ITERATIONS})`],
    package: ['Package the design assets', 'Soft-push to the primary store', 'Start the test pass', 'Send the user survey'],
    validate: ['Finish the test pass', 'Collect & close the survey', 'Polish rough edges'],
    launch: ['Push broadly to additional providers', 'Coordinate the launch sprint', 'Watch the first real metrics'],
    beyond: ['Double down on what converts', 'Cut what does not', 'Plan the next bet'],
  };
  return map[stageKey] || [];
}
