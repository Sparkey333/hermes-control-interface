// Momentum — the orchestrator. Aggregates every project + task, ranks them
// (top projects first, then highest-impact tasks within each), tracks maturity,
// and emits agent work-orders so agents keep spawning and working toward the
// next gate. This is the brain the NEXT app / command center reads from.

import { rankProjects } from './projects.mjs';
import { orderTasks, scoreTask } from './backlog.mjs';
import { STAGES, STAGE_INDEX, stagePlaybook, gateStatus } from './pipeline.mjs';

const isOpen = (t) => t.status === 'open' || t.status === 'in-progress';

/**
 * Build the full prioritization board.
 * @returns {{ rankedProjects, queue, highestImpact, nextWorkOrders, stats }}
 */
export function buildBoard({ projects = [], tasks = [] }, { workOrderCount = 5 } = {}) {
  const rankedProjects = rankProjects(projects, tasks);

  // The mounting list, project-major: each top project's tasks (impact-ordered),
  // then the next project's, and so on down. This is the user's spec exactly.
  const queue = [];
  rankedProjects.forEach((p, rank) => {
    const mine = tasks.filter((t) => t.projectId === p.id && isOpen(t));
    orderTasks(mine, p).forEach((t) => {
      queue.push({
        ...t,
        projectId: p.id,
        projectName: p.name,
        projectStage: p.stage,
        projectRank: rank + 1,
        projectScore: p.score,
      });
    });
  });

  // Alternate lens: highest-impact anywhere, ignoring project order.
  const projById = Object.fromEntries(rankedProjects.map((p) => [p.id, p]));
  const highestImpact = tasks
    .filter(isOpen)
    .map((t) => ({ ...t, score: scoreTask(t, projById[t.projectId]), projectName: projById[t.projectId]?.name || '—' }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);

  // Work orders: the top actionable items, each turned into an agent brief.
  const nextWorkOrders = queue
    .filter((q) => q.status === 'open' && q.score > 0)
    .slice(0, workOrderCount)
    .map((q) => workOrder(q, projById[q.projectId]));

  return { rankedProjects, queue, highestImpact, nextWorkOrders, stats: stats(rankedProjects, tasks) };
}

/** Turn a queued task into a ready-to-run agent work order. */
export function workOrder(task, project) {
  const gate = project ? gateStatus(project, []) : null;
  const playbook = stagePlaybook(project?.stage || task.stage);
  const blockers = gate?.blockers?.map((b) => b.label).join(', ') || 'advance the current stage';
  const prompt = `You are an autonomous build agent. Move this project forward by completing ONE task, well.

PROJECT: ${project?.name || task.projectName || 'project'} — stage: ${project?.stage || '?'} (${project?.stats?.readiness ?? '?'}% ready)
TASK: ${task.title}${task.location ? `\nLOCATION: ${task.location}` : ''}
SOURCE: ${task.source} · kind: ${task.kind} · impact ${task.impact}/5 · effort ${task.effort}/5
WHY NOW: top-ranked open item (project #${task.projectRank ?? '?'}, task score ${task.score}).

Stage playbook:
${playbook.map((s) => `- ${s}`).join('\n')}

Do:
1. Complete the task end to end — no TODOs left in the critical path.
2. If it surfaces new work, push follow-up tasks (don't silently expand scope).
3. Run/update tests; report what changed and the new readiness.
4. If blocked, state exactly what's needed and stop.

Definition of done: the task is shippable and verified. Keep driving toward the next gate: ${blockers}.`;
  return {
    id: task.id,
    project: project?.name || task.projectName,
    projectId: task.projectId,
    title: task.title,
    stage: project?.stage || task.stage,
    score: task.score,
    prompt,
  };
}

function stats(rankedProjects, tasks) {
  const open = tasks.filter(isOpen);
  const byStage = {};
  for (const s of STAGES) byStage[s.key] = 0;
  for (const p of rankedProjects) byStage[p.stage] = (byStage[p.stage] || 0) + 1;
  const avgReadiness = rankedProjects.length
    ? Math.round(rankedProjects.reduce((a, p) => a + (p.stats?.readiness || 0), 0) / rankedProjects.length)
    : 0;
  return {
    projects: rankedProjects.length,
    tasks: tasks.length,
    open: open.length,
    blockers: open.filter((t) => t.kind === 'bug' || t.blocker).length,
    byStage,
    avgReadiness,
    topProject: rankedProjects[0]?.name || null,
  };
}

export { STAGES, STAGE_INDEX };
