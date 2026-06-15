// Handoff prompts — the "hand off an extremely effective prompt to any AI" core.
// Each function returns a ready-to-paste prompt tuned to the gig + chosen vehicle,
// targeted at a specific downstream worker (research, build, listing, socials).

import { VEHICLES } from './spectrum.mjs';
import { titleize } from './util.mjs';

function vehicleOf(key) {
  return VEHICLES.find((v) => v.key === key) || VEHICLES[0];
}

export function buildPrompt(gig, vehicleKey) {
  const v = vehicleOf(vehicleKey);
  return `You are a senior builder shipping a v0 TODAY. Build the smallest version of this that a real user could pay for.

GIG: ${gig.title}
VEHICLE: ${v.name}
TARGET CHANNELS: ${v.stores.join(', ')}
AUDIENCE: ${gig.audience || '(define the sharpest beachhead user first)'}
CORE PROMISE: solve "${gig.problem || gig.title}" 10x better for that one user.

Do this:
1. State the single job-to-be-done and the one screen/flow that delivers it.
2. Choose the leanest stack to ship today; justify in one line.
3. Produce the v0: working code/asset, runnable, no TODOs in the critical path.
4. Define the paywall/price and where money is collected.
5. List exactly what's deliberately cut from v0 and why.
6. Give the 5-step launch checklist for ${v.stores[0]}.

Optimize for "shippable and chargeable today" over "complete". Show your work.`;
}

export function listingPrompt(gig, vehicleKey) {
  const v = vehicleOf(vehicleKey);
  return `You are a conversion copywriter + store-listing specialist. Create the launch listing.

PRODUCT: ${titleize(gig.title)} (${v.name})
PRIMARY STORE: ${v.stores[0]}  |  ALSO: ${v.stores.slice(1, 4).join(', ')}
BUYER: ${gig.audience || '(define them)'}

Produce:
1. 5 name/title options (memorable, searchable).
2. The one-line hook (the scroll-stopper).
3. Short + long store description, benefit-led, with keywords for ${v.stores[0]} search.
4. 5 bullet features framed as outcomes.
5. Screenshot/thumbnail shot-list (what each frame must show).
6. Pricing & any launch-week promo.
7. The exact tags/keywords to set.

Write for the buyer's desire, not the product's specs.`;
}

export function socialPrompt(gig, vehicleKey) {
  const v = vehicleOf(vehicleKey);
  return `You are a founder's social strategist. Plan a 7-day launch content sprint.

PRODUCT: ${titleize(gig.title)} (${v.name})
GOAL: first 10 customers from ONE primary channel.

Deliver:
1. Pick the single best channel for this buyer and say why.
2. A 7-day calendar: one post/day — hook, format, and CTA for each.
3. 3 "build in public" angles that earn attention honestly.
4. 5 reusable hooks I can remix.
5. The DM/outreach script for the first 10 hand-picked prospects.
6. The one metric to watch and the kill/iterate rule.

Keep it doable solo in <45 min/day.`;
}

/** The strategy + project-management plan: phased tasks, owners, and gates. */
export function projectPlan(gig, vehicleKey) {
  const v = vehicleOf(vehicleKey);
  return {
    phases: [
      {
        name: 'Validate (today, 1–2 hrs)',
        tasks: [
          'Run the deep-research prompt; capture the verdict + biggest unknown',
          'Talk to / DM 5 target users; log one "I\'d pay $X"',
          'Confirm the single primary channel',
        ],
        gate: 'GO only if one paid-intent signal exists.',
      },
      {
        name: `Build v0 (${v.name})`,
        tasks: [
          'Run the build prompt → ship the smallest chargeable version',
          'Wire up the way money is collected',
          'Prepare store/listing assets (run the listing prompt)',
        ],
        gate: 'A stranger could buy it without you in the room.',
      },
      {
        name: 'Launch (channel push)',
        tasks: [
          'Publish to ' + v.stores[0],
          'Run the 7-day social sprint (run the social prompt)',
          'Hand-pick + DM the first 10 prospects',
        ],
        gate: 'First dollar, or a clear reason why not.',
      },
      {
        name: 'Reassess & scale or pivot',
        tasks: [
          'Replace simulated numbers with real funnel data',
          'Double down on what converted; cut what didn\'t',
          'Decide: scale this vehicle, add a second, or pivot the gig',
        ],
        gate: 'Evidence-based next bet.',
      },
    ],
    proactiveNudges: [
      `Have you talked to a real ${gig.audience || 'user'} today, or only theorized?`,
      'What is the one thing blocking a first sale right now?',
      'Is today\'s task shippable by tonight? If not, cut scope.',
      'Which existing app of yours could do the next step faster than building anew?',
    ],
  };
}

/** Convenience: build the full prompt pack for a chosen vehicle. */
export function promptPack(gig, vehicleKey, deepResearchPrompt) {
  return {
    research: deepResearchPrompt,
    build: buildPrompt(gig, vehicleKey),
    listing: listingPrompt(gig, vehicleKey),
    social: socialPrompt(gig, vehicleKey),
    plan: projectPlan(gig, vehicleKey),
  };
}
