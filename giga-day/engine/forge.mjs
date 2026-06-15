// Forge — the one-shot orchestrator. A "Giga-Day" is: take a Gig, and in one
// pass produce research → option spectrum → simulations → (on selection) the
// full prompt pack + project plan + ecosystem routing + outbound intents.

import { id, titleize } from './util.mjs';
import { research } from './research.mjs';
import { spectrum } from './spectrum.mjs';
import { simulateAll, simulateVehicle } from './simulate.mjs';
import { promptPack } from './prompts.mjs';
import { buildIntents, routeToEcosystem } from './handoff.mjs';

/** Normalize raw input into a Gig record. */
export function makeGig(input = {}) {
  const title = (input.title || input.gig || '').trim();
  if (!title) throw new Error('A gig needs at least a title (the interest/niche/problem/passion).');
  return {
    id: input.id || id('gig'),
    title,
    name: titleize(title),
    problem: (input.problem || '').trim(),
    passion: (input.passion || '').trim(),
    audience: (input.audience || '').trim(),
    category: input.category || '',
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || new Date().toISOString(),
    selectedVehicle: input.selectedVehicle || null,
  };
}

/**
 * Phase 1 — explore. Research + scored spectrum + a loose simulation of every
 * vehicle so the user sees the full option space with $/time at a glance.
 */
export function explore(gig, depth = 'loose') {
  const r = research(gig);
  const s = spectrum(gig);
  const sims = simulateAll(gig, s.vehicles.map((v) => v.key), depth);
  const simByVehicle = Object.fromEntries(sims.map((x) => [x.vehicle, x]));
  return {
    gig,
    research: r,
    spectrum: s,
    simulations: simByVehicle,
    depth,
  };
}

/**
 * Phase 2 — commit. Given a chosen vehicle, produce the deep sim, the prompt
 * pack, the project plan, ecosystem routing, and the outbound intents.
 */
export function commit(gig, vehicleKey, depth = 'deep') {
  const r = research(gig);
  const sim = simulateVehicle(gig, vehicleKey, depth);
  const prompts = promptPack(gig, vehicleKey, r.deepResearchPrompt);
  const { route, intents } = buildIntents(gig, vehicleKey, prompts);
  return {
    gig: { ...gig, selectedVehicle: vehicleKey },
    vehicle: vehicleKey,
    simulation: sim,
    prompts,
    ecosystem: route,
    intents,
  };
}

/** Full forge in one call (explore + commit to the recommended vehicle). */
export function forge(input, opts = {}) {
  const gig = makeGig(input);
  const exploration = explore(gig, opts.depth || 'loose');
  const chosen = opts.vehicle || exploration.spectrum.recommended;
  const commitment = commit(gig, chosen, opts.deepDepth || 'deep');
  return { ...exploration, committed: commitment };
}

export { routeToEcosystem };
