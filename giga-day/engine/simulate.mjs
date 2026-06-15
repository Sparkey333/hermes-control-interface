// Simulation engine — projects revenue & timeline for a vehicle across three
// scenarios over a set of horizons. Deterministic (seeded by gig+vehicle) and
// fully transparent: every projection ships with the assumptions that made it.
//
// This is a *loose-to-deep* model. It is meant to bound expectations and compare
// options on the same axes — not to promise outcomes. The UI labels it as such.

import { VEHICLES } from './spectrum.mjs';
import { hash, rng, lerp, nice, usd, clamp } from './util.mjs';

const HORIZONS = [
  { key: 'day1', label: 'Day 1', weeks: 0.14 },
  { key: 'week1', label: 'Week 1', weeks: 1 },
  { key: 'month1', label: 'Month 1', weeks: 4.3 },
  { key: 'month3', label: 'Month 3', weeks: 13 },
  { key: 'year1', label: 'Year 1', weeks: 52 },
];

const SCENARIOS = [
  { key: 'conservative', label: 'Conservative', mult: 0.45 },
  { key: 'base', label: 'Base', mult: 1.0 },
  { key: 'optimistic', label: 'Optimistic', mult: 2.4 },
];

/**
 * Simulate one vehicle for a gig.
 * @param {object} gig
 * @param {string} vehicleKey
 * @param {'loose'|'deep'} depth  loose = wide bands; deep = tighter, more assumptions surfaced
 */
export function simulateVehicle(gig, vehicleKey, depth = 'loose') {
  const v = VEHICLES.find((x) => x.key === vehicleKey);
  if (!v) throw new Error(`Unknown vehicle: ${vehicleKey}`);
  const seed = hash(`${gig.title}|${vehicleKey}|${depth}`);
  const r = rng(seed);
  const e = v.econ;

  // Draw the core economic assumptions once, seeded, so they're reproducible.
  const price = e.recurring && e.priceHigh === 0
    ? 0 // pure-audience vehicle: revenue comes via conv→sponsor/affiliate proxy below
    : lerp(r(), e.priceLow, e.priceHigh);
  const reachCap = lerp(r(), e.reach[0], e.reach[1]);
  const conv = lerp(r(), e.conv[0], e.conv[1]);
  const effortDays = lerp(r(), v.effortDays[0], v.effortDays[1]);
  const upfront = nice(lerp(r(), v.upfront[0], v.upfront[1]));

  // For audience vehicles, model revenue as RPM-ish on reached audience.
  const audienceMode = e.priceHigh === 0;
  const rpmu = audienceMode ? lerp(r(), 0.8, 6) : 0; // $ per engaged unit / cycle

  // "deep" tightens the optimistic tail and widens conservative downside,
  // reflecting that more rigor usually means humbler upside + named risks.
  const depthAdj = depth === 'deep' ? { lo: 0.85, hi: 0.8 } : { lo: 1.0, hi: 1.0 };

  const projections = HORIZONS.map((h) => {
    // Audience/reach ramps with a saturating curve over time.
    const ramp = 1 - Math.exp(-h.weeks / (audienceMode ? 16 : 10));
    const reached = reachCap * ramp;

    const row = { horizon: h.key, label: h.label, scenarios: {} };
    for (const sc of SCENARIOS) {
      let m = sc.mult;
      if (sc.key === 'conservative') m *= depthAdj.lo;
      if (sc.key === 'optimistic') m *= depthAdj.hi;

      let revenue;
      if (audienceMode) {
        revenue = reached * (conv * m) * rpmu;
      } else if (e.recurring) {
        // Subscribers accumulate (minus churn) → MRR-ish cumulative-ish proxy.
        const subs = reached * conv * m;
        const monthsActive = Math.max(0.2, h.weeks / 4.3);
        revenue = subs * price * Math.min(monthsActive, 12) * 0.7; // 0.7 = retention drag
      } else {
        revenue = reached * conv * m * price;
      }
      // Before the build is done, revenue is ~0.
      const builtFrac = clamp(h.weeks / (effortDays / 7), 0, 1);
      revenue *= builtFrac;
      row.scenarios[sc.key] = nice(Math.max(0, revenue));
    }
    return row;
  });

  const year1 = projections[projections.length - 1].scenarios;

  return {
    vehicle: vehicleKey,
    vehicleName: v.name,
    depth,
    assumptions: buildAssumptions({ price, reachCap, conv, effortDays, upfront, audienceMode, rpmu, recurring: e.recurring }),
    economics: {
      price: audienceMode ? null : Math.round(price * 100) / 100,
      reachCap: Math.round(reachCap),
      conversionPct: Math.round(conv * 1000) / 10,
      effortDays: Math.round(effortDays * 10) / 10,
      upfrontCost: upfront,
      recurring: !!e.recurring,
    },
    projections,
    summary: {
      timeToFirstDollar: timeToFirstDollar(effortDays),
      year1: { low: year1.conservative, base: year1.base, high: year1.optimistic },
      year1Label: `${usd(year1.conservative)} → ${usd(year1.base)} → ${usd(year1.optimistic)} (Y1: conservative/base/optimistic)`,
    },
  };
}

/** Simulate the whole spectrum at once (used for side-by-side comparison). */
export function simulateAll(gig, vehicleKeys, depth = 'loose') {
  return vehicleKeys.map((k) => simulateVehicle(gig, k, depth));
}

function timeToFirstDollar(effortDays) {
  if (effortDays <= 1) return 'Same day';
  if (effortDays <= 3) return '2–4 days';
  if (effortDays <= 7) return '~1 week';
  if (effortDays <= 14) return '1–2 weeks';
  return '2–4 weeks';
}

function buildAssumptions(a) {
  const out = [];
  if (a.audienceMode) {
    out.push(`Revenue modeled as $${a.rpmu.toFixed(1)} per engaged follower per cycle (sponsor/affiliate proxy).`);
  } else {
    out.push(`Price point assumed at ${usd(a.price)}${a.recurring ? ' / month' : ' one-time'}.`);
  }
  out.push(`First real push reaches ~${Math.round(a.reachCap).toLocaleString()} potential buyers (your one chosen channel).`);
  out.push(`Conversion assumed at ${(a.conv * 100).toFixed(2)}% — replace with your real funnel once live.`);
  out.push(`Build effort ~${a.effortDays.toFixed(1)} day(s); revenue stays near $0 until the build ships.`);
  out.push(`Upfront cost ~${usd(a.upfront)} (tools, fees, assets).`);
  if (a.recurring) out.push('Recurring model includes a 30% retention drag to avoid rosy MRR stacking.');
  out.push('All figures are seeded heuristics for comparison — validate before betting real money/time.');
  return out;
}

export { HORIZONS, SCENARIOS };
