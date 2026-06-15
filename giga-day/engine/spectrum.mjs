// Spectrum engine — given a Gig, propose a *spectrum* of "vehicles" (the shapes
// a business can take), from fast/cheap/low-ceiling to slow/expensive/high-ceiling.
// Each vehicle is scored for fit, so the user always sees options with trade-offs.

import { CATEGORIES, classify } from './taxonomy.mjs';
import { hash, rng, clamp, titleize } from './util.mjs';

/**
 * The vehicle library. `tiers` places each on the effort axis so we can sort the
 * spectrum. `fit` lists categories this vehicle naturally suits (for scoring).
 * `econ` feeds the simulation: priceLow/High (per unit/mo), reach (buyers the
 * first real push can touch), conv (purchase rate), and recurring (subscription?).
 */
export const VEHICLES = [
  {
    key: 'micro',
    name: 'Micro-product (template / PDF / preset)',
    blurb: 'A tiny digital good you can finish today and sell on Gumroad/Etsy.',
    tier: 1, effortDays: [0.5, 2], upfront: [0, 60],
    fit: ['education', 'content', 'app', 'maker'],
    stores: ['Gumroad', 'Etsy', 'Notion', 'Payhip'],
    econ: { priceLow: 7, priceHigh: 39, reach: [200, 3000], conv: [0.005, 0.03], recurring: false },
    pros: ['Shippable in hours', 'Near-zero cost', 'Validates demand cheaply'],
    cons: ['Low ceiling per unit', 'Easy to copy', 'Needs volume or upsell'],
  },
  {
    key: 'content',
    name: 'Content engine + affiliate / sponsor',
    blurb: 'Build an audience around the gig; monetize via sponsors, affiliates, products.',
    tier: 2, effortDays: [1, 5], upfront: [0, 120],
    fit: ['content', 'education', 'game', 'service'],
    stores: ['YouTube', 'Substack', 'TikTok', 'Spotify', 'Patreon'],
    econ: { priceLow: 0, priceHigh: 0, reach: [500, 50000], conv: [0.01, 0.05], recurring: true },
    pros: ['Compounding distribution', 'Owns the audience', 'Feeds every other vehicle'],
    cons: ['Slow to revenue', 'Algorithm dependent', 'Cadence is relentless'],
  },
  {
    key: 'game',
    name: 'Premium game / app on a store',
    blurb: 'Ship a focused paid title to the App Store / Mac App Store / Steam / itch.',
    tier: 3, effortDays: [1, 14], upfront: [0, 200],
    fit: ['game', 'app'],
    stores: ['Apple App Store', 'Mac App Store', 'Steam', 'itch.io', 'Google Play'],
    econ: { priceLow: 1.99, priceHigh: 14.99, reach: [300, 20000], conv: [0.01, 0.06], recurring: false },
    pros: ['Store distribution & credibility', 'One build, many buyers', 'Portfolio-able'],
    cons: ['Discoverability is hard', 'Review queues & fees', 'Needs a hook + trailer'],
  },
  {
    key: 'saas',
    name: 'Micro-SaaS / paid web tool',
    blurb: 'A focused subscription tool that solves one painful job-to-be-done.',
    tier: 4, effortDays: [3, 21], upfront: [20, 300],
    fit: ['app', 'service', 'education'],
    stores: ['Web (SaaS)', 'Product Hunt', 'Chrome Web Store', 'Mac App Store'],
    econ: { priceLow: 5, priceHigh: 49, reach: [150, 8000], conv: [0.01, 0.05], recurring: true },
    pros: ['Recurring revenue', 'High ceiling', 'Defensible with depth'],
    cons: ['Longest to ship', 'Ongoing support load', 'Churn must be managed'],
  },
  {
    key: 'service',
    name: 'Productized service / done-for-you',
    blurb: 'Sell your skill as a fixed-scope package — fastest path to real dollars.',
    tier: 2, effortDays: [0.5, 3], upfront: [0, 80],
    fit: ['service', 'maker', 'app', 'commerce'],
    stores: ['Direct / Website', 'Upwork', 'Thumbtack', 'LinkedIn'],
    econ: { priceLow: 150, priceHigh: 2500, reach: [20, 600], conv: [0.02, 0.12], recurring: false },
    pros: ['Cash this week', 'Validates willingness-to-pay fast', 'Funds the product'],
    cons: ['Trades time for money', 'Caps at your hours', 'Feast-or-famine'],
  },
  {
    key: 'commerce',
    name: 'Marketplace listings / reselling',
    blurb: 'List physical or digital goods across marketplaces; let volume do the work.',
    tier: 2, effortDays: [0.5, 4], upfront: [40, 500],
    fit: ['commerce', 'maker'],
    stores: ['eBay', 'Etsy', 'Shopify', 'Amazon', 'Reverb', 'Facebook Marketplace'],
    econ: { priceLow: 12, priceHigh: 180, reach: [100, 6000], conv: [0.01, 0.04], recurring: false },
    pros: ['Built-in buyer traffic', 'Proven demand per category', 'Scales with listings'],
    cons: ['Platform fees & policy risk', 'Sourcing & shipping', 'Thin margins'],
  },
];

/**
 * Build the scored spectrum for a gig. Returns vehicles sorted by fit score,
 * each annotated with a normalized 0..100 score and a 1-line rationale.
 */
export function spectrum(gig) {
  const { category } = classify(gig);
  const heat = CATEGORIES[category].market.heat;
  const seed = hash(gig.title + '|spectrum');
  const r = rng(seed);

  const scored = VEHICLES.map((v) => {
    let s = 0.35; // baseline
    if (v.fit.includes(category)) s += 0.4;
    // Passion projects reward content/game; problems reward saas/service.
    if (gig.passion && (v.key === 'content' || v.key === 'game')) s += 0.08;
    if (gig.problem && (v.key === 'saas' || v.key === 'service')) s += 0.08;
    // In hot categories, fast/cheap vehicles de-risk; in quiet ones, service validates.
    if (heat >= 0.75 && v.tier <= 2) s += 0.05;
    if (heat < 0.6 && v.key === 'service') s += 0.06;
    s += (r() - 0.5) * 0.06; // small seeded jitter
    s = clamp(s, 0.05, 0.99);
    return {
      ...v,
      score: Math.round(s * 100),
      rationale: rationale(v, category, gig),
    };
  }).sort((a, b) => b.score - a.score);

  return { category, recommended: scored[0].key, vehicles: scored };
}

function rationale(v, category, gig) {
  const fits = v.fit.includes(category);
  const topic = titleize(gig.title || 'this gig');
  if (fits && v.tier <= 2) return `Natural fit for ${topic} and shippable fast — strong "today" candidate.`;
  if (fits) return `Natural fit for ${topic}; higher ceiling but more build time.`;
  if (v.key === 'service') return `Off-category, but the fastest way to turn ${topic} into real cash this week.`;
  return `A stretch for ${topic} — keep as a later expansion, not the day-one move.`;
}
