// The Dhikr tab's scenes: a picture that grows as the reciter counts. Each is an SVG with a set number of pieces
// (class "pc"); `paint` lights the share of them that matches how far the count has come, and sets --f (0 to 1) for
// the parts that change smoothly. Drawn for this app; colours are the scene's own so they read the same in dark mode.

const W = 240, H = 200;
const rnd = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const f1 = (x) => Math.round(x * 10) / 10;
const pc = (i, body, extra = '') => `<g class="pc" style="--i:${i}" ${extra}>${body}</g>`;
const range = (n) => [...Array(n).keys()];

const SCENES = {
  beads: {
    name: 'Prayer beads', bg: ['#FFF4E3', '#F6E3C6'],
    svg() {
      const n = 33;
      const beads = range(n).map((i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        return pc(i, `<circle cx="${f1(120 + 72 * Math.cos(a))}" cy="${f1(96 + 72 * Math.sin(a))}" r="7"/>`);
      }).join('');
      return `<circle cx="120" cy="96" r="72" fill="none" stroke="#C9AE86" stroke-width="1.5"/>
        <path d="M120 168 v12 m-6 0 h12 l-3 16 h-6z" fill="#B8894A"/>${beads}`;
    },
  },
  garden: {
    name: 'Garden', bg: ['#E9F6FF', '#D5EEDB'],
    svg() {
      const r = rnd(7), cols = ['#F28AA0', '#F5C04A', '#B48CF2', '#FF9E6B', '#F7F1E3'];
      const plants = range(14).map((i) => {
        const row = i < 7 ? 0 : 1, x = 24 + (i % 7) * 32 + (row ? 16 : 0), base = row ? 186 : 164, h = 34 + r() * 22;
        const c = cols[i % cols.length];
        return pc(i, `<path d="M${x} ${base} q${f1(r() * 6 - 3)} ${-h / 2} 0 ${-h}" stroke="#3F9A5A" stroke-width="3" fill="none"/>
          <path d="M${x} ${base - h * 0.45} q-11 -4 -13 -12 q10 0 13 10z M${x} ${base - h * 0.6} q11 -4 13 -12 q-10 0 -13 10z" fill="#58B36F"/>
          ${range(5).map((k) => `<circle cx="${f1(x + 6 * Math.cos(k * 1.256))}" cy="${f1(base - h + 6 * Math.sin(k * 1.256))}" r="5" fill="${c}"/>`).join('')}
          <circle cx="${x}" cy="${f1(base - h)}" r="3.6" fill="#E8A32E"/>`, `data-o="b"`);
      }).join('');
      return `<path d="M0 150 Q60 138 120 148 T240 146 V200 H0z" fill="#9BD08A"/><path d="M0 172 Q80 160 160 170 T240 168 V200 H0z" fill="#7DBF6E"/>${plants}`;
    },
  },
  scale: {
    name: 'The balance', bg: ['#FBF3FF', '#EDE2F7'],
    svg() {
      const pearls = range(15).map((i) => {
        const row = i < 5 ? 0 : i < 9 ? 1 : i < 12 ? 2 : i < 14 ? 3 : 4, k = [0, 5, 9, 12, 14][row], w = [5, 4, 3, 2, 1][row];
        const x = 170 - (w - 1) * 6 + (i - k) * 12;
        return pc(i, `<circle cx="${x}" cy="${118 - row * 10}" r="5.6"/>`);
      }).join('');
      return `<rect x="116" y="40" width="8" height="140" rx="3" fill="#8A6BB0"/><path d="M96 186 h48 l-8 -10 h-32z" fill="#8A6BB0"/>
        <circle cx="120" cy="40" r="7" fill="#C9A443"/>
        <g class="tilt"><rect x="40" y="37" width="160" height="6" rx="3" fill="#C9A443"/>
          <path d="M50 43 L34 104 M50 43 L66 104 M190 43 L174 124 M190 43 L206 124" stroke="#B59A5A" stroke-width="1.4"/>
          <path d="M28 104 h44 q-4 12 -22 12 q-18 0 -22 -12z" fill="#C9A443"/>
          <g class="pan-r"><path d="M148 124 h44 q-4 12 -22 12 q-18 0 -22 -12z" fill="#C9A443"/>${pearls}</g></g>`;
    },
  },
  treasure: {
    name: 'Treasure', bg: ['#FFF7E0', '#F4E1B5'],
    svg() {
      const r = rnd(11), cols = ['#3FB6A8', '#E2557B', '#F5C04A', '#6C8CF0', '#9BE07A'];
      const gems = range(20).map((i) => {
        const x = 70 + r() * 100, y = 112 - (i / 20) * 62 + r() * 10, c = cols[i % 5], s = 7 + r() * 4;
        return pc(i, `<path d="M${f1(x)} ${f1(y - s)} l${f1(s)} ${f1(s * 0.7)} l${f1(-s * 0.4)} ${f1(s)} h${f1(-s * 1.2)} l${f1(-s * 0.4)} ${f1(-s)}z" fill="${c}" stroke="#fff" stroke-width="0.8"/>`);
      }).join('');
      return `${gems}<path d="M56 118 h128 v54 a6 6 0 0 1 -6 6 h-116 a6 6 0 0 1 -6 -6z" fill="#9A5B2E"/>
        <path d="M56 118 h128 v12 h-128z" fill="#7A4521"/><rect x="110" y="126" width="20" height="18" rx="3" fill="#E8B54A"/>
        <path d="M70 118 v60 M170 118 v60" stroke="#E8B54A" stroke-width="5"/>`;
    },
  },
  forgive: {
    name: 'Washed clean', bg: ['#F2FAFF', '#DDEFF8'], clear: true,
    svg() {
      const r = rnd(5);
      const marks = range(24).map((i) => pc(i, `<ellipse cx="${f1(52 + r() * 136)}" cy="${f1(42 + r() * 112)}" rx="${f1(6 + r() * 9)}" ry="${f1(5 + r() * 7)}" fill="#5C5048"/>`)).join('');
      return `<rect x="36" y="28" width="168" height="144" rx="16" fill="#FFFFFF" stroke="#BFD9E6" stroke-width="2"/>
        <rect class="glow" x="36" y="28" width="168" height="144" rx="16" fill="#E9F7FF"/>${marks}
        <g class="glow"><circle cx="186" cy="44" r="4" fill="#9ED8F5"/><circle cx="56" cy="158" r="3" fill="#9ED8F5"/></g>`;
    },
  },
  mend: {
    name: 'Mended in gold', bg: ['#F4F1EC', '#E4DDD2'],
    svg() {
      const pts = range(16).map((k) => { const a = (k * Math.PI) / 8, r = k % 2 ? 58 : 80; return `${f1(120 + r * Math.cos(a))},${f1(100 + r * Math.sin(a))}`; }).join(' ');
      const r = rnd(3);
      const cracks = range(16).map((i) => {
        const a = (i / 16) * Math.PI * 2 + 0.2, len = 50 + r() * 20;
        let x = 120 + 8 * Math.cos(a), y = 100 + 8 * Math.sin(a), d = `M${f1(x)} ${f1(y)}`;
        for (let s = 1; s <= 4; s += 1) { const aa = a + (r() - 0.5) * 0.6; x += (len / 4) * Math.cos(aa); y += (len / 4) * Math.sin(aa); d += ` L${f1(x)} ${f1(y)}`; }
        return pc(i, `<path d="${d}"/>`);
      }).join('');
      return `<polygon points="${pts}" fill="#2F6F6A" stroke="#1F4D4A" stroke-width="3"/>
        <polygon points="${pts}" fill="none" stroke="#7FB9B2" stroke-width="1" transform="translate(120 100) scale(0.78) translate(-120 -100)"/>
        <circle cx="120" cy="100" r="16" fill="#E9DFC8"/>${cracks}`;
    },
  },
  provision: {
    name: 'Harvest', bg: ['#FFF8E6', '#F7E6B8'],
    svg() {
      const stalks = range(12).map((i) => {
        const x = 26 + i * 17.5, h = 70 + ((i * 37) % 30), b = 178;
        const grains = range(6).map((k) => `<ellipse cx="${f1(x + (k % 2 ? 4 : -4))}" cy="${b - h + 6 + k * 6}" rx="3.4" ry="6" transform="rotate(${k % 2 ? 24 : -24} ${f1(x + (k % 2 ? 4 : -4))} ${b - h + 6 + k * 6})" fill="#E0A93A"/>`).join('');
        return pc(i, `<path d="M${x} ${b} v${-h + 10}" stroke="#C9922E" stroke-width="2.4"/>${grains}<path d="M${x} ${b - h + 2} v-10" stroke="#E0A93A" stroke-width="1.4"/>`, 'data-o="b"');
      }).join('');
      return `<circle cx="196" cy="44" r="18" fill="#FFD66B" class="glow"/><path d="M0 170 Q120 160 240 170 V200 H0z" fill="#B98A4E"/>${stalks}`;
    },
  },
  relief: {
    name: 'Clouds part', bg: ['#DDEBF7', '#BFD7EE'], clear: true,
    svg() {
      const spots = [[60, 70], [120, 56], [180, 74], [84, 110], [150, 108], [40, 140], [118, 146], [196, 136]];
      const clouds = spots.map(([x, y], i) => pc(i, `<g fill="#8C9AAD"><ellipse cx="${x}" cy="${y}" rx="34" ry="16"/><circle cx="${x - 12}" cy="${y - 8}" r="15"/><circle cx="${x + 12}" cy="${y - 12}" r="18"/></g>`, `data-d="${i % 2 ? 1 : -1}"`)).join('');
      return `<g class="glow"><circle cx="120" cy="100" r="74" fill="#FFF3C4"/><circle cx="120" cy="100" r="40" fill="#FFD45E"/></g>${clouds}`;
    },
  },
  cool: {
    name: 'Cool water', bg: ['#EAF8FB', '#D2EEF3'],
    svg() {
      const r = rnd(9);
      const bubbles = range(12).map((i) => pc(i, `<circle cx="${f1(76 + r() * 88)}" cy="${f1(120 + r() * 50)}" r="${f1(2.5 + r() * 3)}" fill="#FFFFFF" fill-opacity="0.8"/>`)).join('');
      return `<defs><clipPath id="sc-jar"><path d="M70 64 h100 v100 a20 20 0 0 1 -20 20 h-60 a20 20 0 0 1 -20 -20z"/></clipPath></defs>
        <g clip-path="url(#sc-jar)"><rect class="level" x="60" y="44" width="120" height="140" fill="#4FB6D6"/>
        <path class="level" d="M60 44 q15 -6 30 0 t30 0 t30 0 t30 0 v6 h-120z" fill="#7DD0E6"/>${bubbles}</g>
        <path d="M70 64 h100 v100 a20 20 0 0 1 -20 20 h-60 a20 20 0 0 1 -20 -20z M62 56 h116 v8 h-116z" fill="none" stroke="#2E7F99" stroke-width="3"/>
        <path d="M120 18 q-9 14 0 20 q9 -6 0 -20z" fill="#4FB6D6"/>`;
    },
  },
  lanterns: {
    name: 'Lanterns', bg: ['#22264A', '#141733'], dark: true,
    svg() {
      const lan = range(9).map((i) => {
        const x = 24 + i * 24, drop = 34 + (i % 3) * 18;
        return pc(i, `<path d="M${x} ${f1(22 + Math.abs(4 - i) * -2 + 10)} v${drop - 22}" stroke="#8D8AA8" stroke-width="1"/>
          <path d="M${x - 7} ${drop + 4} h14 l-2 -6 h-10z" fill="#B48A3C"/>
          <path class="lamp" d="M${x - 8} ${drop + 4} h16 q2 14 -8 26 q-10 -12 -8 -26z"/>
          <path d="M${x - 4} ${drop + 30} h8 l-4 6z" fill="#B48A3C"/>`);
      }).join('');
      return `<path d="M0 20 Q120 52 240 20" stroke="#8D8AA8" stroke-width="1.4" fill="none"/>${lan}
        <path d="M0 168 h240 v32 h-240z" fill="#2E3260"/><path d="M40 168 v-26 q14 -18 28 0 v26z M150 168 v-34 q18 -24 36 0 v34z" fill="#2E3260"/>`;
    },
  },
  shield: {
    name: 'Fortress', bg: ['#EEF2F7', '#D9E1EC'],
    svg() {
      const bricks = range(24).map((i) => {
        const row = Math.floor(i / 6), col = i % 6, off = row % 2 ? 13 : 0;
        return pc(i, `<rect x="${44 + col * 26 + off - (row % 2 ? 13 : 0)}" y="${170 - (row + 1) * 20}" width="24" height="18" rx="3"/>`);
      }).join('');
      return `<path d="M40 172 h160" stroke="#9AA7B8" stroke-width="3"/>${bricks}
        <path class="glow" d="M120 10 l36 13 v22 q0 24 -36 36 q-36 -12 -36 -36 v-22z" fill="#4C7DC9" stroke="#2D5698" stroke-width="3"/>
        <path class="glow" d="M107 45 l9 9 l18 -20" stroke="#FFFFFF" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    },
  },
  stars: {
    name: 'Night sky', bg: ['#1B2450', '#0B1030'], dark: true,
    svg() {
      const r = rnd(21);
      const stars = range(30).map((i) => {
        const x = 14 + r() * 212, y = 14 + r() * 150, s = 2 + r() * 3.2;
        return pc(i, `<path d="M${f1(x)} ${f1(y - s * 2)} Q${f1(x)} ${f1(y)} ${f1(x + s * 2)} ${f1(y)} Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y + s * 2)} Q${f1(x)} ${f1(y)} ${f1(x - s * 2)} ${f1(y)} Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y - s * 2)}z"/>`);
      }).join('');
      return `${stars}<path d="M188 30 a22 22 0 1 0 16 38 a18 18 0 1 1 -16 -38z" fill="#F7E3A1"/>
        <path d="M0 178 q40 -16 80 -4 q40 -18 80 -2 q40 -14 80 0 V200 H0z" fill="#121634"/>`;
    },
  },
  light: {
    name: 'Lamp of light', bg: ['#FFF8EA', '#F9E7C8'],
    svg() {
      const rays = range(24).map((i) => {
        const a = (i / 24) * Math.PI * 2, r1 = 34, r2 = 58 + (i % 2) * 16;
        return pc(i, `<path d="M${f1(120 + r1 * Math.cos(a))} ${f1(80 + r1 * Math.sin(a))} L${f1(120 + r2 * Math.cos(a))} ${f1(80 + r2 * Math.sin(a))}"/>`);
      }).join('');
      return `<circle class="glow" cx="120" cy="80" r="88" fill="url(#sc-halo)"/>
        <defs><radialGradient id="sc-halo"><stop offset="0" stop-color="#FFE8A0"/><stop offset="1" stop-color="#FFE8A0" stop-opacity="0"/></radialGradient></defs>${rays}
        <path d="M120 54 q-7 -10 0 -18 q7 8 0 18z" fill="#F29B38"/><circle cx="120" cy="80" r="22" fill="#FFF5D6" stroke="#D9A441" stroke-width="2.5"/>
        <path d="M120 68 q-6 8 0 16 q6 -8 0 -16z" fill="#F2B33D"/>
        <path d="M94 102 h52 l-6 18 h-40z" fill="#C98F3A"/><path d="M106 120 h28 l4 40 h-36z" fill="#B47C2E"/><path d="M92 160 h56 v8 h-56z" fill="#8E5F22"/>`;
    },
  },
  calm: {
    name: 'Still water', bg: ['#2C3E66', '#1A2848'], dark: true,
    svg() {
      const rings = range(10).map((i) => pc(i, `<ellipse cx="120" cy="148" rx="${14 + i * 10}" ry="${4 + i * 2.6}" fill="none"/>`)).join('');
      return `<circle cx="120" cy="58" r="24" fill="#F4EBCF"/><path d="M0 120 h240 v80 h-240z" fill="#1F3157"/>
        <path d="M0 120 q30 -14 60 -4 q30 -20 70 -4 q40 -12 110 0 v8 h-240z" fill="#16243F"/>${rings}
        <ellipse class="glow" cx="120" cy="148" rx="8" ry="3" fill="#F4EBCF"/>`;
    },
  },
};

export const SCENE_IDS = Object.keys(SCENES);
export const sceneName = (id) => (SCENES[id] || SCENES.beads).name;

/** Draws a scene into `el` (its whole content). Returns the number of pieces. */
export function drawScene(el, id) {
  const s = SCENES[id] || SCENES.beads;
  const sid = SCENES[id] ? id : 'beads';
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="scene sc-${sid}${s.dark ? ' dark' : ''}${s.clear ? ' clear' : ''}" aria-hidden="true" focusable="false"
    style="background:linear-gradient(170deg, ${s.bg[0]}, ${s.bg[1]})">${s.svg()}</svg>`;
  return el.querySelectorAll('.pc').length;
}

/** How many of `pieces` are lit at fraction f (0 to 1). */
export const litCount = (f, pieces) => Math.max(0, Math.min(pieces, Math.floor(f * pieces + 1e-9)));

/** Lights the pieces for fraction f. Returns the piece that was just lit, if one was. */
export function paint(el, f) {
  const svg = el.querySelector('svg');
  if (!svg) return null;
  svg.style.setProperty('--f', String(f));
  const pcs = el.querySelectorAll('.pc');
  const lit = litCount(f, pcs.length);
  let fresh = null;
  pcs.forEach((p, i) => {
    const on = i < lit;
    if (on && !p.classList.contains('on')) fresh = p;
    p.classList.toggle('on', on);
  });
  svg.classList.toggle('full', f >= 1);
  return fresh;
}
