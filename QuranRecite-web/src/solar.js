// Build the Solar System, for kids: the Sun and the eight planets, each placed by the child in the middle or on one of
// eight rings. A body that goes in the right place stays and starts to orbit; a wrong one goes back with a gentle hint.
// This module holds the bodies and the rules; solarview.js draws them.

/** ring: the orbit, counted from the Sun (0 = Mercury), or null for the Sun in the middle. size: drawn radius. */
export const BODIES = [
  { id: 'sun', name: 'Sun', ring: null, size: 20, color: '#FFC233', glow: '#FF8A00',
    fact: 'The Sun is a star. It gives us light and warmth, and over a million Earths could fit inside it!' },
  { id: 'mercury', name: 'Mercury', ring: 0, size: 4, color: '#A9A39C', glow: '#6E6861',
    fact: 'Mercury is the smallest planet and the closest to the Sun. A year there is only 88 days!' },
  { id: 'venus', name: 'Venus', ring: 1, size: 6, color: '#E8C27A', glow: '#B8863A',
    fact: 'Venus is the hottest planet, hotter even than Mercury, because thick clouds trap the heat.' },
  { id: 'earth', name: 'Earth', ring: 2, size: 6.5, color: '#3D8BFD', glow: '#1F9D55',
    fact: 'Earth is our home: the only planet we know with oceans of water and living things.' },
  { id: 'mars', name: 'Mars', ring: 3, size: 5, color: '#D2563A', glow: '#8E2B17',
    fact: 'Mars is called the Red Planet because its dust is full of rust. It has the tallest volcano we know.' },
  { id: 'jupiter', name: 'Jupiter', ring: 4, size: 13, color: '#D9A877', glow: '#9C6A3F',
    fact: 'Jupiter is the biggest planet. Its Great Red Spot is a storm larger than the whole Earth!' },
  { id: 'saturn', name: 'Saturn', ring: 5, size: 11, color: '#E9D29A', glow: '#B89A52', rings: true,
    fact: 'Saturn has beautiful rings made of ice and rock, some pieces as small as sand and some as big as houses.' },
  { id: 'uranus', name: 'Uranus', ring: 6, size: 8.5, color: '#8FE0E6', glow: '#4AA9B3',
    fact: 'Uranus spins on its side, as if it is rolling around the Sun like a ball.' },
  { id: 'neptune', name: 'Neptune', ring: 7, size: 8, color: '#6E9BFF', glow: '#3F5FE0',
    fact: 'Neptune is the farthest planet. It is very cold and has the fastest winds in the Solar System.' },
];

export const RINGS = 8;
/** Drawing geometry, in SVG units around the centre (0, 0). */
export const SUN_ZONE = 30;
export const ringRadius = (i) => 46 + i * 20;
/** Seconds for one orbit on screen: inner planets go round faster, as they really do. */
export const orbitSeconds = (i) => Math.round(6 * Math.pow(1.45, i));

export const byId = (id) => BODIES.find((b) => b.id === id);

/** The slot at a point: 'sun' in the middle, a ring number, or null when it is outside the board. */
export function slotAt(x, y) {
  const d = Math.hypot(x, y);
  if (d < SUN_ZONE) return 'sun';
  if (d > ringRadius(RINGS - 1) + 14) return null;
  let best = 0;
  for (let i = 1; i < RINGS; i++) if (Math.abs(ringRadius(i) - d) < Math.abs(ringRadius(best) - d)) best = i;
  return best;
}

/**
 * Tries to place a body in a slot. placed: the ids already in place. Returns { ok, placed, hint }: on ok the new
 * list; otherwise placed unchanged and a kind hint for the child.
 */
export function place(placed, id, slot) {
  const b = byId(id);
  if (!b || slot === null || slot === undefined) return { ok: false, placed, hint: '' };
  if (placed.includes(id)) return { ok: true, placed, hint: '' };
  if (b.ring === null) {
    if (slot === 'sun') return { ok: true, placed: [...placed, id], hint: '' };
    return { ok: false, placed, hint: 'The Sun is the star in the middle. Put it in the centre!' };
  }
  if (slot === 'sun') return { ok: false, placed, hint: `${b.name} is a planet. Planets go round the Sun on a ring.` };
  if (slot === b.ring) return { ok: true, placed: [...placed, id], hint: '' };
  const taken = BODIES.find((x) => x.ring === slot && placed.includes(x.id));
  if (taken) return { ok: false, placed, hint: `${taken.name} is already on that ring. Try another one!` };
  return { ok: false, placed, hint: slot > b.ring ? `${b.name} is closer to the Sun. Try a ring further in!` : `${b.name} is further from the Sun. Try a ring further out!` };
}

export const complete = (placed) => BODIES.every((b) => placed.includes(b.id));

/** The saved build, kept to known ids. */
export function loadPlaced(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem('solarPlaced'));
    return Array.isArray(v) ? v.filter((id, i) => byId(id) && v.indexOf(id) === i) : [];
  } catch { return []; }
}
export function savePlaced(placed, storage = globalThis.localStorage) {
  try { storage?.setItem('solarPlaced', JSON.stringify(placed)); } catch { /* private mode: not kept */ }
}

/** The bodies in the tray, shuffled so the order is part of the puzzle (rand for tests). */
export function shuffled(rand = Math.random) {
  const a = BODIES.map((b) => b.id);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
