// Shared deterministic helpers for the Giga-Day engine.
// Everything that "simulates" is reproducible: the same Gig always yields the
// same numbers, so a plan can be revisited, compared, and trusted.

/** FNV-1a 32-bit hash → stable integer seed from any string. */
export function hash(str) {
  let h = 0x811c9dc5;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32 — tiny seeded PRNG. Returns a function producing [0,1). */
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a float in [min,max] from a 0..1 sample. */
export const lerp = (r, min, max) => min + (max - min) * r;

/** Round to a "nice" human number (no false precision on simulated money). */
export function nice(n) {
  if (n >= 100000) return Math.round(n / 5000) * 5000;
  if (n >= 10000) return Math.round(n / 500) * 500;
  if (n >= 1000) return Math.round(n / 50) * 50;
  if (n >= 100) return Math.round(n / 5) * 5;
  return Math.round(n);
}

/** Format a number as USD, compactly. */
export function usd(n) {
  const v = Math.round(n);
  if (Math.abs(v) >= 1000000) return '$' + (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (Math.abs(v) >= 1000) return '$' + (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return '$' + v.toLocaleString('en-US');
}

/** A short, URL-safe id with a timestamp prefix for natural sort order. */
export function id(prefix = 'gig') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Clamp helper. */
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Title-case a slug-ish string. */
export function titleize(s) {
  return String(s || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
