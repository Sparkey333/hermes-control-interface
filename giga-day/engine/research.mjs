// Research engine — turns a Gig into a structured market-research brief.
// It does NOT pretend to know the live market. It frames the right questions,
// estimates rough bands from the category, and emits a copy-paste deep-research
// prompt that a real research agent (IterationZ-ResearchAI, Claude, etc.) runs.

import { CATEGORIES, classify } from './taxonomy.mjs';
import { hash, rng, lerp, nice, usd, titleize } from './util.mjs';

export function research(gig) {
  const { category, scores } = classify(gig);
  const def = CATEGORIES[category];
  const seed = hash(gig.title + '|research');
  const r = rng(seed);

  // Rough SOM band (serviceable, obtainable) pulled from the category and
  // nudged by a seeded factor so distinct gigs read differently.
  const [lo, hi] = def.market.som;
  const somLow = nice(lerp(r(), lo, lo * 3));
  const somHigh = nice(lerp(r(), hi * 0.4, hi));

  const secondary = Object.entries(scores)
    .sort((a, b) => b[1] - a[1])
    .slice(1, 3)
    .filter(([, v]) => v > 0.2)
    .map(([k]) => CATEGORIES[k].label);

  return {
    category,
    categoryLabel: def.label,
    secondarySignals: secondary,
    heat: def.market.heat,
    competitionLevel: heatLabel(def.market.heat),
    marketBand: { low: somLow, high: somHigh, label: `${usd(somLow)}–${usd(somHigh)} obtainable / yr (heuristic)` },
    demandSignals: demandSignals(gig, category),
    competitorArchetypes: competitors(category),
    differentiators: differentiators(gig, category),
    risks: risks(category),
    validationChecklist: validation(gig),
    stores: def.stores,
    deepResearchPrompt: deepResearchPrompt(gig, category, def),
    disclaimer:
      'Bands and scores are heuristic seeds, not live data. Run the deep-research prompt to replace them with cited figures.',
  };
}

function heatLabel(h) {
  if (h >= 0.8) return 'Crowded & fast — differentiation is everything';
  if (h >= 0.65) return 'Active — winnable with a sharp wedge';
  if (h >= 0.5) return 'Moderate — room for a focused entrant';
  return 'Quiet — validate that demand actually exists';
}

function demandSignals(gig, category) {
  const topic = titleize(gig.title || 'your gig');
  const base = [
    `Search interest: are people Googling "${gig.title}" or its problem? (Trends, autocomplete)`,
    `Communities: count active subreddits / Discords / forums discussing this`,
    `Willingness to pay: do existing paid products exist? At what price?`,
    `Recency: are new entrants launching, or has it gone quiet?`,
  ];
  const byCat = {
    game: [`Wishlists & "looking for a game like X" threads for ${topic}`, 'Streamer/Let\'s-Play coverage of the genre'],
    app: ['Feature requests / 1-star reviews on incumbents (gap = wedge)', 'G2 / Product Hunt comment demand'],
    content: ['Existing creators\' view counts & engagement on the topic', 'Sponsor presence (proof of ad spend)'],
    maker: ['Etsy/Tindie sales counts on comparable items', 'Crowdfunding traction for similar devices'],
    service: ['Job-board demand & freelance gig volume', 'Inbound asks you already get for free'],
    commerce: ['Sold listings (not just active) on the marketplaces', 'Margin after fees & shipping'],
    education: ['Course enrollment counts & review volume', 'Newsletter sizes in the niche'],
  };
  return [...base, ...(byCat[category] || [])];
}

function competitors(category) {
  const map = {
    game: ['Polished indie incumbent', 'Free clone flood', 'Big-studio adjacent title'],
    app: ['Bloated legacy incumbent', 'Cheap "good enough" tool', 'Open-source DIY option'],
    content: ['Established big creator', 'Algorithm-native upstart', 'Brand/media outlet'],
    maker: ['Mass-produced budget import', 'Premium boutique maker', 'DIY/open-hardware kit'],
    service: ['Full-service agency (expensive)', 'Race-to-the-bottom freelancer', 'In-house/DIY'],
    commerce: ['Category-leading reseller', 'Brand selling direct', 'Liquidation/bulk seller'],
    education: ['Celebrity-instructor course', 'Free YouTube equivalent', 'University/cert program'],
  };
  return map[category] || map.app;
}

function differentiators(gig, category) {
  const angle = gig.passion ? `your real edge: "${gig.passion}"` : 'a sharper point of view';
  return [
    `Wedge: serve one specific user 10x better than the generalists (${angle}).`,
    'Speed: ship a usable v0 today; iterate in public.',
    'Story: an authentic founder narrative the incumbents can\'t copy.',
    category === 'app' || category === 'game'
      ? 'AI-native: build features that were impractical before agentic tooling.'
      : 'Bundle: pair the core with a service/community layer for margin.',
  ];
}

function risks(category) {
  const base = ['Building before validating demand', 'Underpricing / no clear monetization', 'No distribution plan (build-it-and-they-come)'];
  const byCat = {
    game: ['Store discoverability is brutal; need a hook + trailer', 'Scope creep kills 1-day momentum'],
    app: ['Support & maintenance load compounds', 'Incumbent ships your feature'],
    content: ['Algorithm dependency; slow compounding', 'Burnout from cadence'],
    maker: ['Unit economics / shipping eat margin', 'Inventory & returns risk'],
    service: ['Trading time for money caps scale', 'Feast-or-famine pipeline'],
    commerce: ['Platform fees & policy changes', 'Sourcing reliability'],
    education: ['Refunds & completion expectations', 'Content goes stale'],
  };
  return [...base, ...(byCat[category] || [])];
}

function validation(gig) {
  return [
    { step: 'Find 5 people who have this problem and talk to them', done: false },
    { step: 'Confirm at least one paid alternative exists (or a clear reason none does)', done: false },
    { step: 'Get one "I would pay for that" with a number attached', done: false },
    { step: 'Define the smallest thing you can ship today', done: false },
    { step: 'Pick the single channel where your buyer already hangs out', done: false },
  ];
}

export function deepResearchPrompt(gig, category, def) {
  return `You are a rigorous market-research analyst. Research the opportunity below and return a cited brief.

GIG: ${gig.title}
PROBLEM/ANGLE: ${gig.problem || '(infer from title)'}
AUDIENCE: ${gig.audience || '(propose the sharpest beachhead audience)'}
CATEGORY (assumed): ${def.label}
TARGET CHANNELS: ${def.stores.join(', ')}

Deliver, with sources and dates for every number:
1. Market size — TAM / SAM / SOM with the math, not just figures.
2. Demand evidence — search trends, community sizes, paid-product prices, recency of new entrants.
3. Competitor map — 5–8 real products: positioning, price, strengths, the gap each leaves open.
4. The wedge — the single under-served user and the 10x-better promise for them.
5. Monetization — 3 concrete models with realistic price points and unit economics.
6. Go-to-market — the ONE channel to win first and the exact first 10 customers.
7. Risks & kill-criteria — what would prove this is a bad idea, fast.
8. Verdict — go / pivot / no-go, with confidence and the biggest unknown to resolve next.

Flag every assumption. Prefer "unknown — here's how to find out" over a confident guess.`;
}
