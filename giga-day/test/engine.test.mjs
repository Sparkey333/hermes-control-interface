import { test } from 'node:test';
import assert from 'node:assert/strict';

import { classify, CATEGORIES } from '../engine/taxonomy.mjs';
import { research } from '../engine/research.mjs';
import { spectrum, VEHICLES } from '../engine/spectrum.mjs';
import { simulateVehicle, simulateAll } from '../engine/simulate.mjs';
import { makeGig, explore, commit, forge } from '../engine/forge.mjs';
import { loadEcosystem, routeToEcosystem, buildIntents } from '../engine/handoff.mjs';
import { promptPack } from '../engine/prompts.mjs';

const gameGig = { title: 'retro pixel roguelike for the Mac App Store', passion: 'old-school dungeon crawlers' };
const saasGig = { title: 'tool to automate fishing report summaries', problem: 'anglers waste hours reading scattered reports' };

test('classify routes keywords to the right category', () => {
  assert.equal(classify(gameGig).category, 'game');
  assert.equal(classify(saasGig).category, 'app');
  assert.ok(CATEGORIES[classify({ title: 'sell vintage guitars on every marketplace' }).category]);
});

test('classify respects an explicit category override', () => {
  const c = classify({ title: 'anything', category: 'service' });
  assert.equal(c.category, 'service');
  assert.equal(c.explicit, true);
});

test('research is deterministic and self-describing', () => {
  const a = research(gameGig);
  const b = research(gameGig);
  assert.deepEqual(a.marketBand, b.marketBand, 'same gig → same band');
  assert.ok(a.deepResearchPrompt.includes(gameGig.title));
  assert.ok(a.demandSignals.length >= 4);
  assert.ok(a.validationChecklist.length >= 3);
});

test('spectrum scores every vehicle and recommends a fit', () => {
  const s = spectrum(gameGig);
  assert.equal(s.vehicles.length, VEHICLES.length);
  assert.ok(s.vehicles.every((v) => v.score >= 0 && v.score <= 100));
  // Sorted descending by score.
  for (let i = 1; i < s.vehicles.length; i++) assert.ok(s.vehicles[i - 1].score >= s.vehicles[i].score);
  // A game gig should surface the game vehicle highly.
  const top3 = s.vehicles.slice(0, 3).map((v) => v.key);
  assert.ok(top3.includes('game'));
});

test('simulation is reproducible, ordered by horizon, and bounded by scenario', () => {
  const a = simulateVehicle(saasGig, 'saas', 'loose');
  const b = simulateVehicle(saasGig, 'saas', 'loose');
  assert.deepEqual(a.projections, b.projections, 'seeded → identical');
  for (const row of a.projections) {
    assert.ok(row.scenarios.conservative <= row.scenarios.base, 'conservative <= base');
    assert.ok(row.scenarios.base <= row.scenarios.optimistic, 'base <= optimistic');
  }
  // Day 1 should not exceed Year 1 in the base case (monotonic-ish growth).
  const day1 = a.projections[0].scenarios.base;
  const year1 = a.projections[a.projections.length - 1].scenarios.base;
  assert.ok(day1 <= year1);
  assert.ok(a.assumptions.length >= 4);
});

test('simulateAll covers the whole spectrum', () => {
  const keys = VEHICLES.map((v) => v.key);
  const sims = simulateAll(saasGig, keys, 'loose');
  assert.equal(sims.length, keys.length);
});

test('makeGig requires a title', () => {
  assert.throws(() => makeGig({}), /title/);
  const g = makeGig({ title: '  cool thing  ' });
  assert.equal(g.title, 'cool thing');
  assert.ok(g.id.startsWith('gig_'));
});

test('explore returns research + spectrum + a sim per vehicle', () => {
  const g = makeGig(saasGig);
  const r = explore(g);
  assert.ok(r.research && r.spectrum);
  assert.equal(Object.keys(r.simulations).length, VEHICLES.length);
});

test('ecosystem map loads and routes to real repos', () => {
  const eco = loadEcosystem();
  assert.ok(eco.links.length > 5);
  const route = routeToEcosystem(saasGig, 'saas');
  assert.ok(route.research && route.research[0].repo === 'IterationZ-ResearchAI');
  assert.ok(route.build.some((l) => l.repo === 'AI-Business-Builder'));
});

test('commit produces prompts, plan, and outbound intents', () => {
  const g = makeGig(gameGig);
  const c = commit(g, 'game', 'deep');
  assert.ok(c.prompts.build.includes(g.title));
  assert.ok(c.prompts.plan.phases.length >= 3);
  assert.ok(c.intents.length >= 4);
  // There must be a gatekeeper gate-request before any action runs.
  assert.ok(c.intents.some((i) => i.type === 'gate-request' && i.status === 'awaiting-approval'));
});

test('buildIntents always includes promote + gate-request', () => {
  const g = makeGig(saasGig);
  const prompts = promptPack(g, 'saas', research(g).deepResearchPrompt);
  const { intents } = buildIntents(g, 'saas', prompts);
  const types = intents.map((i) => i.type);
  assert.ok(types.includes('promote'));
  assert.ok(types.includes('gate-request'));
  assert.ok(types.includes('deep-research'));
  assert.ok(types.includes('build-entity'));
});

test('forge runs the full pipeline end to end', () => {
  const f = forge(gameGig);
  assert.ok(f.research && f.spectrum && f.committed);
  assert.equal(f.committed.vehicle, f.spectrum.recommended);
  assert.ok(f.committed.intents.length >= 4);
});
