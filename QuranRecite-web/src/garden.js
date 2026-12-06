// My Garden, the pure part: each dhikr finished on a day plants one thing in the reciter's own garden, by the
// dhikr's category (an olive tree after salah, a sunflower for the morning and evening adhkar, a lily on the stream
// for forgiveness, ...). Plants grow over their first days. Nothing is scored or compared: it is a quiet picture of
// the days you remembered Allah, kept on this phone.

/** Logical size of the garden picture. */
export const GW = 360;
export const GH = 230;
/** Where the ground starts and ends (plants stand between). */
export const TOP = 122;
export const BOTTOM = 222;

/** What each category plants. */
export const PLANT = {
  'after-salah': 'olive', 'morning-evening': 'sunflower', praise: 'tulip', forgiveness: 'lily', salawat: 'rose',
  hardship: 'palm', provision: 'wheat', protection: 'cypress', sleep: 'moonflower', prophets: 'cedar',
  'quran-duas': 'jasmine', guidance: 'lantern',
};
export const PLANT_NAME = {
  olive: ['an olive tree', 'olive trees'], sunflower: ['a sunflower', 'sunflowers'], tulip: ['a tulip', 'tulips'],
  lily: ['a water lily', 'water lilies'], rose: ['a rose', 'roses'], palm: ['a date palm', 'date palms'],
  wheat: ['wheat', 'sheaves of wheat'], cypress: ['a cypress', 'cypresses'], moonflower: ['a moonflower', 'moonflowers'],
  cedar: ['a cedar', 'cedars'], jasmine: ['jasmine', 'jasmine bushes'], lantern: ['a lantern', 'lanterns'],
};
export const plantOf = (cat) => PLANT[cat] || 'tulip';

/** The most plants drawn at once (the newest); older ones are still counted. */
export const MAX_SHOWN = 160;
/** The most entries kept on the phone. */
export const MAX_KEPT = 2000;

/** A steady number from 0 to 1 for a text, so each plant keeps its place every time the garden is drawn. */
export function hash01(s, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The stream's middle line at x: it winds across the lower garden. */
export const streamY = (x) => 186 + 11 * Math.sin(x / 58 + 0.6) + 4 * Math.sin(x / 23);

const dayNum = (d) => { const [y, m, dd] = d.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, dd) / 864e5); };

/** Whole days from `d` (YYYY-MM-DD) to `today`. */
export const ageDays = (d, today) => Math.max(0, dayNum(today) - dayNum(d));

/** How grown a plant is: a sprout on its first day, full grown from its third. */
export const growth = (age) => Math.min(1, 0.4 + 0.3 * age);

/**
 * Places the garden: for each entry { id, d } whose category is known, its plant, place (x, y: where it stands),
 * size for depth (s) and growth. Sorted back to front for drawing.
 */
export function layout(entries, catOf, today) {
  const seen = new Map();
  const out = [];
  for (const e of entries.slice(-MAX_SHOWN)) {
    const cat = catOf(e.id);
    if (!cat) continue;
    const kind = plantOf(cat);
    const key = `${e.d}|${e.id}`;
    const n = (seen.get(key) || 0) + 1; seen.set(key, n);
    const seed = `${key}|${n}`;
    const x = 14 + hash01(seed, 1) * (GW - 28);
    let y;
    if (kind === 'lily') {
      y = streamY(x) + (hash01(seed, 2) - 0.5) * 10;
    } else {
      y = TOP + 4 + hash01(seed, 2) * (BOTTOM - TOP - 4);
      const off = y - streamY(x);
      if (Math.abs(off) < 14) y = streamY(x) + (off < 0 ? -16 : 16); // not in the water
      y = Math.min(BOTTOM + 4, Math.max(TOP + 2, y));
    }
    const age = ageDays(e.d, today);
    out.push({ id: e.id, d: e.d, cat, kind, x, y, s: 0.72 + ((y - TOP) / (BOTTOM - TOP)) * 0.7, age, grow: growth(age), seed: hash01(seed, 3) });
  }
  return out.sort((a, b) => a.y - b.y);
}

/** Counts by plant, most first: [[kind, n], ...]. */
export function tally(entries, catOf) {
  const m = new Map();
  for (const e of entries) { const c = catOf(e.id); if (c) m.set(plantOf(c), (m.get(plantOf(c)) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/** "3 olive trees, a sunflower and 2 roses". */
export function describe(t) {
  const parts = t.map(([k, n]) => (n === 1 ? PLANT_NAME[k][0] : `${n} ${PLANT_NAME[k][1]}`));
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** The plant nearest a point (logical units), if one is close enough. */
export function hit(items, x, y) {
  let best = null, bd = Infinity;
  for (const it of items) {
    const k = it.s * it.grow;
    const cy = it.y - (it.kind === 'lily' ? 2 : 18 * k);
    const d = Math.hypot(x - it.x, y - cy);
    if (d < Math.max(14, 26 * k) && d < bd) { bd = d; best = it; }
  }
  return best;
}
