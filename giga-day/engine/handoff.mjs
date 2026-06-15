// Handoff engine — the "communicate up to higher apps/agents" layer.
// Giga-Day is the deep researcher + decision forge; it does not run the business
// itself. It produces structured INTENTS and drops them in a durable outbox that
// downstream agents (NEXT app / Orrery, RIKU / jarvis gatekeeper, AI-Business-
// Builder, etc.) can pick up. Files = the contract; backed up in git.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { id } from './util.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ECOSYSTEM_PATH = join(__dir, '..', 'data', 'ecosystem.json');

export function loadEcosystem() {
  return JSON.parse(readFileSync(ECOSYSTEM_PATH, 'utf8'));
}

/**
 * Given a gig + chosen vehicle, recommend which existing repos to route to,
 * by pipeline stage, using the ecosystem map. Vehicle nudges publish targets.
 */
export function routeToEcosystem(gig, vehicleKey) {
  const eco = loadEcosystem();
  const stagesWanted = ['research', 'build', 'market', 'command', 'gatekeeper'];
  if (vehicleKey === 'commerce' || vehicleKey === 'micro') stagesWanted.push('publish');

  const byStage = {};
  for (const link of eco.links) {
    if (!stagesWanted.includes(link.stage)) continue;
    (byStage[link.stage] ||= []).push(link);
  }
  // Best fit first within each stage.
  const order = { perfect: 0, 'candidate-NEXT': 1, 'candidate-RIKU': 1, strong: 2, sibling: 3, adjacent: 4 };
  for (const k of Object.keys(byStage)) {
    byStage[k].sort((a, b) => (order[a.fit] ?? 9) - (order[b.fit] ?? 9));
  }
  return byStage;
}

/**
 * Build the set of outbound intents for a forged gig. These are the messages
 * Giga-Day "sends up". They're returned (and persisted by the server) — nothing
 * is executed here; a gatekeeper approves first.
 */
export function buildIntents(gig, vehicleKey, prompts) {
  const route = routeToEcosystem(gig, vehicleKey);
  const pick = (stage) => (route[stage] && route[stage][0] ? route[stage][0].repo : null);

  const intents = [];

  // 1. Promote to the NEXT app / command center (Orrery) — make it a tracked project.
  intents.push({
    id: id('intent'),
    to: pick('command') || 'NEXT',
    type: 'promote',
    summary: `Track "${gig.title}" as an active project (vehicle: ${vehicleKey}).`,
    payload: { gig: gig.id, title: gig.title, vehicle: vehicleKey, stage: 'forged' },
    status: 'queued',
  });

  // 2. Gate-request to RIKU / jarvis — approval before any spend/external action.
  intents.push({
    id: id('intent'),
    to: pick('gatekeeper') || 'RIKU',
    type: 'gate-request',
    summary: `Approve launch actions for "${gig.title}" (publishing, outreach, any spend).`,
    payload: {
      gig: gig.id,
      requestedActions: ['publish-listing', 'social-outreach', 'tool-signups'],
      estimatedSpend: 'under upfront cost in the simulation',
    },
    status: 'awaiting-approval',
  });

  // 3. Research handoff to IterationZ-ResearchAI.
  intents.push({
    id: id('intent'),
    to: pick('research') || 'IterationZ-ResearchAI',
    type: 'deep-research',
    summary: `Run cited deep research for "${gig.title}".`,
    payload: { gig: gig.id, prompt: prompts.research },
    status: 'queued',
  });

  // 4. Build handoff to AI-Business-Builder.
  intents.push({
    id: id('intent'),
    to: pick('build') || 'AI-Business-Builder',
    type: 'build-entity',
    summary: `Build v0 of "${gig.title}" as ${vehicleKey}.`,
    payload: { gig: gig.id, vehicle: vehicleKey, prompt: prompts.build, listing: prompts.listing },
    status: 'queued',
  });

  // 5. Marketing handoff.
  if (route.market && route.market[0]) {
    intents.push({
      id: id('intent'),
      to: route.market[0].repo,
      type: 'marketing-assets',
      summary: `Produce launch content for "${gig.title}".`,
      payload: { gig: gig.id, social: prompts.social },
      status: 'queued',
    });
  }

  return { route, intents };
}
