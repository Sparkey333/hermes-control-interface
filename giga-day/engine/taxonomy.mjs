// Taxonomy — classify a raw "Gig" (interest / niche / problem / passion) into a
// category. The category sets the market bands, the menu of viable "vehicles"
// (business shapes), and the channels/stores that matter.

import { hash } from './util.mjs';

/**
 * Each category carries rough, openly-labelled market bands (annual, USD) and a
 * "heat" 0..1 reflecting how crowded/fast it moves. These are heuristics meant
 * to seed thinking and the simulation — not ground truth. The app says so.
 */
export const CATEGORIES = {
  game: {
    label: 'Game / Interactive',
    keywords: ['game', 'play', 'puzzle', 'rpg', 'arcade', 'retro', 'pixel', 'roguelike', 'tamagotchi', 'card', 'board', 'level', 'quest', 'multiplayer'],
    market: { som: [5e3, 2e5], heat: 0.85 },
    stores: ['Apple App Store', 'Mac App Store', 'Steam', 'itch.io', 'Google Play', 'Web (Play)'],
  },
  app: {
    label: 'App / SaaS / Tool',
    keywords: ['app', 'saas', 'tool', 'dashboard', 'tracker', 'automation', 'automate', 'summar', 'agent', 'workflow', 'productivity', 'crm', 'planner', 'sync', 'api'],
    market: { som: [1e4, 5e5], heat: 0.8 },
    stores: ['Web (SaaS)', 'Mac App Store', 'Apple App Store', 'Chrome Web Store', 'Product Hunt'],
  },
  content: {
    label: 'Content / Media / Audience',
    keywords: ['content', 'youtube', 'podcast', 'newsletter', 'blog', 'video', 'film', 'channel', 'creator', 'music', 'art', 'story', 'film'],
    market: { som: [2e3, 3e5], heat: 0.75 },
    stores: ['YouTube', 'Substack', 'Spotify', 'TikTok', 'Patreon', 'Gumroad'],
  },
  maker: {
    label: 'Physical / Maker / Hardware',
    keywords: ['hardware', 'pi', 'arduino', 'drone', 'print', '3d', 'aquaponics', 'solar', 'miner', 'device', 'kit', 'build', 'pcb', 'cnc'],
    market: { som: [3e3, 1.5e5], heat: 0.6 },
    stores: ['Etsy', 'Shopify', 'Amazon Handmade', 'Tindie', 'Kickstarter'],
  },
  service: {
    label: 'Service / Agency / Expertise',
    keywords: ['service', 'consult', 'agency', 'coaching', 'freelance', 'design', 'engineering', 'audit', 'done-for-you', 'fishing report', 'guide'],
    market: { som: [5e3, 4e5], heat: 0.5 },
    stores: ['Direct / Website', 'Upwork', 'Thumbtack', 'LinkedIn', 'Referral'],
  },
  commerce: {
    label: 'Commerce / Marketplace / Reselling',
    keywords: ['sell', 'store', 'marketplace', 'resell', 'listing', 'ebay', 'reverb', 'merch', 'dropship', 'flip', 'inventory', 'product'],
    market: { som: [4e3, 6e5], heat: 0.7 },
    stores: ['Shopify', 'eBay', 'Etsy', 'Amazon', 'Facebook Marketplace', 'Reverb'],
  },
  education: {
    label: 'Education / Info Product',
    keywords: ['course', 'tutorial', 'learn', 'teach', 'study', 'guide', 'book', 'reading', 'gamified', 'skill', 'template', 'notion'],
    market: { som: [3e3, 3.5e5], heat: 0.65 },
    stores: ['Gumroad', 'Teachable', 'Udemy', 'Notion', 'Substack', 'Web'],
  },
};

export const DEFAULT_CATEGORY = 'app';

/**
 * Score every category against the gig text and return the best match plus the
 * ranked scores (so the UI can show "we also see notes of X").
 */
export function classify(gig) {
  const text = [gig.title, gig.problem, gig.passion, gig.audience, gig.notes]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // Explicit override wins.
  if (gig.category && CATEGORIES[gig.category]) {
    return { category: gig.category, scores: scoreAll(text), explicit: true };
  }

  const scores = scoreAll(text);
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const top = ranked[0];
  const category = top && top[1] > 0 ? top[0] : DEFAULT_CATEGORY;
  return { category, scores, explicit: false };
}

function scoreAll(text) {
  const scores = {};
  for (const [key, def] of Object.entries(CATEGORIES)) {
    let s = 0;
    for (const kw of def.keywords) {
      if (text.includes(kw)) s += kw.length > 4 ? 2 : 1;
    }
    // A tiny deterministic tiebreaker keeps ordering stable for ties.
    scores[key] = s + (hash(key) % 7) / 100;
  }
  return scores;
}
