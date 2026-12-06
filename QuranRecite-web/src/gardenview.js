// My Garden, drawn: a valley with a winding stream under a sky that follows the time of day (dawn, day, dusk and a
// starry night), and the plants your finished adhkar planted, swaying a little, with fireflies after sunset. Drawn
// on a canvas for this app (no images). With animations off, or when the phone asks for less motion, it is drawn once.
import { GW, GH, TOP, streamY, layout } from './garden.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const mix = (h1, h2, t) => {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const c = (s) => Math.round(((a >> s) & 255) + ((((b >> s) & 255) - ((a >> s) & 255)) * t));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};
function glow(g, x, y, r, color, a = 1) {
  if (r <= 0 || a <= 0) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

// ---- The sky by the hour ----
const SKIES = [ // [hour, top, bottom, hills near, hills far]
  [0, '#141E3C', '#2E3F6E', '#24453A', '#2B3F55'],
  [4.5, '#1D2A50', '#5A5A8A', '#2C5140', '#3D4E6A'],
  [6, '#F2A97E', '#FCE2C0', '#5E9A5C', '#9BB89A'],
  [8, '#8FCDEB', '#E4F4FA', '#6DB36A', '#A8D3B0'],
  [16, '#8FCDEB', '#E4F4FA', '#6DB36A', '#A8D3B0'],
  [18, '#F08F6E', '#F9D2A2', '#5E9A5C', '#B59B9A'],
  [19.5, '#3A3A70', '#8E6A8C', '#335B45', '#5A5878'],
  [21, '#141E3C', '#2E3F6E', '#24453A', '#2B3F55'],
  [24, '#141E3C', '#2E3F6E', '#24453A', '#2B3F55'],
];
export function skyAt(hour) {
  let i = 0;
  while (i < SKIES.length - 2 && SKIES[i + 1][0] <= hour) i += 1;
  const [h0, ...a] = SKIES[i], [h1, ...b] = SKIES[i + 1];
  const t = clamp((hour - h0) / (h1 - h0));
  const night = hour < 5 || hour >= 20 ? 1 : hour < 6 ? (6 - hour) : hour >= 19 ? (hour - 19) : 0;
  return { top: mix(a[0], b[0], t), bottom: mix(a[1], b[1], t), near: mix(a[2], b[2], t), far: mix(a[3], b[3], t), night: clamp(night) };
}

// ---- Plants. Each is drawn standing at (0, 0), growing upwards, k: its size. ----
const P = {
  olive(g, k, sw) {
    g.strokeStyle = '#7A5A3A'; g.lineWidth = 4 * k; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-3 * k, -12 * k, sw * 20 * k, -24 * k); g.stroke();
    for (const [x, y, r, c] of [[-9, -26, 9, '#7E9A6A'], [9, -27, 10, '#6F8E5E'], [0, -34, 11, '#8AA676'], [-3, -24, 7, '#9BB585']]) {
      g.fillStyle = c; g.beginPath(); g.arc((x + sw * 22) * k, y * k, r * k, 0, TAU); g.fill();
    }
    g.fillStyle = '#3E4A2A'; for (const [x, y] of [[-6, -30], [5, -22], [10, -33]]) { g.beginPath(); g.ellipse((x + sw * 22) * k, y * k, 1.6 * k, 2.2 * k, 0, 0, TAU); g.fill(); }
  },
  cedar(g, k, sw) {
    g.fillStyle = '#6B4A2E'; g.fillRect(-2 * k, -10 * k, 4 * k, 10 * k);
    [[-10, 22, '#2F6B47'], [-20, 18, '#357A50'], [-29, 13, '#3F8A5A'], [-37, 8, '#4B9A66']].forEach(([y, w, c], i) => {
      const dx = sw * (i + 1) * 6 * k;
      g.fillStyle = c; g.beginPath(); g.ellipse(dx, y * k, w * k, 5.5 * k, 0, 0, TAU); g.fill();
    });
  },
  palm(g, k, sw) {
    g.strokeStyle = '#9A7448'; g.lineWidth = 3.4 * k; g.lineCap = 'round';
    const tx = (6 + sw * 26) * k, ty = -44 * k;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-4 * k, -24 * k, tx, ty); g.stroke();
    g.strokeStyle = '#3E8A4E'; g.lineWidth = 2.4 * k;
    for (const a of [-2.8, -2.2, -1.6, -1.0, -0.4, 0.2]) {
      g.beginPath(); g.moveTo(tx, ty);
      g.quadraticCurveTo(tx + Math.cos(a) * 12 * k, ty + Math.sin(a) * 10 * k - 4 * k, tx + Math.cos(a) * 20 * k, ty + Math.sin(a) * 6 * k + 8 * k); g.stroke();
    }
    g.fillStyle = '#B5652E'; for (const [x, y] of [[-2, 3], [2, 4], [0, 6]]) { g.beginPath(); g.arc(tx + x * k, ty + y * k, 1.8 * k, 0, TAU); g.fill(); }
  },
  cypress(g, k, sw) {
    g.fillStyle = '#6B4A2E'; g.fillRect(-1.5 * k, -6 * k, 3 * k, 6 * k);
    g.fillStyle = '#2E6448'; g.beginPath();
    g.moveTo(-7 * k, -6 * k); g.quadraticCurveTo(-9 * k, -30 * k, sw * 18 * k, -52 * k); g.quadraticCurveTo(9 * k, -30 * k, 7 * k, -6 * k); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.ellipse(-2 * k, -26 * k, 2 * k, 14 * k, 0.1, 0, TAU); g.fill();
  },
  stem(g, k, sw, h, color = '#4E9A4E') {
    g.strokeStyle = color; g.lineWidth = 1.8 * k; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0, -h * 0.5 * k, sw * h * 0.6 * k, -h * k); g.stroke();
    g.fillStyle = '#5DAA58';
    g.beginPath(); g.ellipse(-4 * k, -h * 0.35 * k, 4 * k, 1.8 * k, -0.6, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(4 * k, -h * 0.5 * k, 4 * k, 1.8 * k, 0.6, 0, TAU); g.fill();
    return [sw * h * 0.6 * k, -h * k];
  },
  sunflower(g, k, sw) {
    const [x, y] = P.stem(g, k, sw, 30);
    g.fillStyle = '#F6C431';
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * 5 * k, y + Math.sin(a) * 5 * k, 3.6 * k, 1.6 * k, a, 0, TAU); g.fill(); }
    g.fillStyle = '#6B4423'; g.beginPath(); g.arc(x, y, 3.6 * k, 0, TAU); g.fill();
  },
  tulip(g, k, sw, color = '#EE7FA6') {
    const [x, y] = P.stem(g, k, sw, 20);
    g.fillStyle = color; g.beginPath();
    g.moveTo(x - 4.5 * k, y); g.quadraticCurveTo(x - 5 * k, y - 8 * k, x - 2.5 * k, y - 9 * k); g.lineTo(x, y - 6 * k); g.lineTo(x + 2.5 * k, y - 9 * k);
    g.quadraticCurveTo(x + 5 * k, y - 8 * k, x + 4.5 * k, y); g.quadraticCurveTo(x, y + 3 * k, x - 4.5 * k, y); g.fill();
  },
  rose(g, k, sw) {
    const [x, y] = P.stem(g, k, sw, 22, '#3F7F45');
    g.fillStyle = '#D2405A'; g.beginPath(); g.arc(x, y - 3 * k, 5 * k, 0, TAU); g.fill();
    g.strokeStyle = '#9E2240'; g.lineWidth = 0.9 * k;
    g.beginPath(); g.arc(x, y - 3 * k, 3.2 * k, 0.4, 4.6); g.stroke(); g.beginPath(); g.arc(x + 0.4 * k, y - 3 * k, 1.5 * k, 2, 6.5); g.stroke();
  },
  moonflower(g, k, sw, _t, night) {
    const [x, y] = P.stem(g, k, sw, 22);
    if (night > 0.2) glow(g, x, y - 2 * k, 12 * k, '#E6E0FF', 0.5 * night);
    g.fillStyle = '#F3EEFF';
    for (let i = 0; i < 5; i += 1) { const a = (i / 5) * TAU - Math.PI / 2; g.beginPath(); g.ellipse(x + Math.cos(a) * 3.6 * k, y - 2 * k + Math.sin(a) * 3.6 * k, 3.4 * k, 2.2 * k, a, 0, TAU); g.fill(); }
    g.fillStyle = '#B9A6F0'; g.beginPath(); g.arc(x, y - 2 * k, 1.6 * k, 0, TAU); g.fill();
  },
  jasmine(g, k, sw) {
    for (const [x, y, r] of [[-6, -6, 7], [6, -7, 7.5], [0, -12, 8]]) { g.fillStyle = '#3F8A50'; g.beginPath(); g.arc((x + sw * 8) * k, y * k, r * k, 0, TAU); g.fill(); }
    g.fillStyle = '#FFFFFF';
    for (const [x, y] of [[-8, -9], [-2, -16], [5, -12], [9, -5], [-4, -4], [2, -8]]) {
      for (let i = 0; i < 5; i += 1) { const a = (i / 5) * TAU; g.beginPath(); g.arc((x + sw * 8) * k + Math.cos(a) * 1.3 * k, y * k + Math.sin(a) * 1.3 * k, 0.9 * k, 0, TAU); g.fill(); }
    }
  },
  wheat(g, k, sw) {
    for (const [dx, h] of [[-4, 24], [0, 28], [4, 23]]) {
      const tx = (dx + sw * h * 0.5) * k, ty = -h * k;
      g.strokeStyle = '#C9A24A'; g.lineWidth = 1.2 * k; g.beginPath(); g.moveTo(dx * 0.3 * k, 0); g.quadraticCurveTo(dx * 0.6 * k, -h * 0.5 * k, tx, ty); g.stroke();
      g.fillStyle = '#E2B652';
      for (let i = 0; i < 4; i += 1) { g.beginPath(); g.ellipse(tx - 1.3 * k, ty + i * 2.6 * k, 1.2 * k, 2 * k, -0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(tx + 1.3 * k, ty + i * 2.6 * k + 1, 1.2 * k, 2 * k, 0.5, 0, TAU); g.fill(); }
    }
  },
  lily(g, k, sw, t) {
    const bob = Math.sin(t * 1.5 + sw * 9) * 0.6;
    g.fillStyle = '#3F9A5A'; g.beginPath(); g.ellipse(0, bob, 10 * k, 3.6 * k, 0, 0.35, TAU - 0.1); g.lineTo(0, bob); g.fill();
    g.fillStyle = '#F6A9C6';
    for (let i = 0; i < 6; i += 1) { const a = -Math.PI / 2 + (i - 2.5) * 0.45; g.beginPath(); g.ellipse(Math.cos(a) * 3 * k, bob - 2 * k + Math.sin(a) * 3 * k, 1.6 * k, 3.4 * k, a + Math.PI / 2, 0, TAU); g.fill(); }
    g.fillStyle = '#F7D45C'; g.beginPath(); g.arc(0, bob - 2.5 * k, 1.4 * k, 0, TAU); g.fill();
  },
  lantern(g, k, sw, t, night) {
    g.strokeStyle = '#5A4632'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -30 * k); g.lineTo(6 * k, -30 * k); g.stroke();
    const x = 6 * k + sw * 6 * k, y = -24 * k;
    const flick = 0.85 + 0.15 * Math.sin(t * 7 + sw * 20);
    glow(g, x, y, (10 + 14 * night) * k, '#FFC85A', (0.3 + 0.5 * night) * flick);
    g.strokeStyle = '#5A4632'; g.lineWidth = 0.8 * k; g.beginPath(); g.moveTo(6 * k, -30 * k); g.lineTo(x, y - 5 * k); g.stroke();
    g.fillStyle = '#FFD98A'; g.beginPath(); g.moveTo(x - 3.5 * k, y - 4 * k); g.lineTo(x + 3.5 * k, y - 4 * k); g.lineTo(x + 2.5 * k, y + 4 * k); g.lineTo(x - 2.5 * k, y + 4 * k); g.closePath(); g.fill();
    g.fillStyle = '#5A4632'; g.fillRect(x - 4 * k, y - 5.5 * k, 8 * k, 1.8 * k); g.fillRect(x - 3 * k, y + 3.6 * k, 6 * k, 1.5 * k);
  },
};

function drawPlant(g, it, t, night, chosen) {
  const k = it.s * it.grow;
  const sway = Math.sin(t * 1.1 + it.seed * 12) * 0.05 * (it.kind === 'cypress' || it.kind === 'cedar' ? 0.5 : 1);
  g.save(); g.translate(it.x, it.y);
  if (it.kind !== 'lily') { g.fillStyle = 'rgba(20,50,20,0.18)'; g.beginPath(); g.ellipse(0, 0, 9 * k, 2.4 * k, 0, 0, TAU); g.fill(); }
  if (chosen) { g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.ellipse(0, 1, 14 * k + 4, 4 * k + 2, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
  if (it.age === 0) glow(g, 0, -10 * k, 22 * k, '#FFF2B0', 0.35 + 0.15 * Math.sin(t * 2 + it.seed * 6)); // planted today
  (P[it.kind] || P.tulip)(g, k, sway, t, night);
  g.restore();
}

/** Draws the whole garden at time t (seconds) and hour of day. */
function paint(g, items, t, hour, chosen, stars, flies) {
  const sky = skyAt(hour);
  let gr = g.createLinearGradient(0, 0, 0, TOP + 10);
  gr.addColorStop(0, sky.top); gr.addColorStop(1, sky.bottom);
  g.fillStyle = gr; g.fillRect(0, 0, GW, GH);
  // Stars, then the sun or the moon on its arc.
  if (sky.night > 0) for (const s of stars) { g.fillStyle = `rgba(255,255,255,${sky.night * (0.45 + 0.4 * Math.sin(t * 1.3 + s.p))})`; g.fillRect(s.x, s.y, s.r, s.r); }
  const dayArc = clamp((hour - 5.5) / 14), nightArc = clamp(((hour + 24 - 19.5) % 24) / 10);
  if (hour >= 5.5 && hour < 19.5) {
    const x = 30 + dayArc * (GW - 60), y = 100 - Math.sin(dayArc * Math.PI) * 78;
    glow(g, x, y, 34, '#FFE7A0', 0.6); g.fillStyle = '#FFF4C8'; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill();
  } else {
    const x = 30 + nightArc * (GW - 60), y = 100 - Math.sin(nightArc * Math.PI) * 74;
    glow(g, x, y, 26, '#DDE6FF', 0.3);
    // A crescent: the moon's disc less a second disc, kept inside the first.
    g.save(); g.beginPath(); g.arc(x, y, 9, 0, TAU); g.clip();
    g.fillStyle = '#F4F1E2'; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.arc(x + 4.5, y - 2.5, 8, 0, TAU, true); g.fill('evenodd');
    g.restore();
  }
  // Hills, far then near.
  g.fillStyle = sky.far; g.beginPath(); g.moveTo(0, TOP);
  for (let x = 0; x <= GW; x += 10) g.lineTo(x, TOP - 18 - 14 * Math.sin(x / 70 + 1) - 6 * Math.sin(x / 23));
  g.lineTo(GW, TOP + 10); g.lineTo(0, TOP + 10); g.fill();
  g.fillStyle = sky.near; g.beginPath(); g.moveTo(0, TOP + 4);
  for (let x = 0; x <= GW; x += 10) g.lineTo(x, TOP - 4 - 8 * Math.sin(x / 50 + 3));
  g.lineTo(GW, GH); g.lineTo(0, GH); g.fill();
  gr = g.createLinearGradient(0, TOP, 0, GH);
  gr.addColorStop(0, rgba('#000000', 0)); gr.addColorStop(1, rgba('#0B2A12', 0.18 + 0.25 * sky.night));
  g.fillStyle = gr; g.fillRect(0, TOP - 10, GW, GH - TOP + 10);
  // The stream, with moving light on it.
  g.fillStyle = mix('#6EC3E0', '#2C4A78', sky.night); g.beginPath();
  for (let x = 0; x <= GW; x += 6) g.lineTo(x, streamY(x) - 7 - 1.5 * Math.sin(x / 9));
  for (let x = GW; x >= 0; x -= 6) g.lineTo(x, streamY(x) + 7 + 1.5 * Math.sin(x / 11));
  g.closePath(); g.fill();
  g.strokeStyle = `rgba(255,255,255,${0.45 - 0.2 * sky.night})`; g.lineWidth = 1; g.lineCap = 'round';
  for (let i = 0; i < 9; i += 1) {
    const x = ((i * 47 + t * 14) % (GW + 40)) - 20;
    g.beginPath(); g.moveTo(x, streamY(x) - 1); g.lineTo(x + 10, streamY(x + 10) - 1); g.stroke();
  }
  // Plants, back to front.
  for (const it of items) drawPlant(g, it, t, sky.night, chosen === it);
  // Fireflies after sunset.
  if (sky.night > 0.1) for (const f of flies) {
    const x = f.x + Math.sin(t * f.s + f.p) * 16, y = f.y + Math.cos(t * f.s * 0.8 + f.p) * 8;
    const a = sky.night * (0.5 + 0.5 * Math.sin(t * 3 + f.p * 3));
    glow(g, x, y, 5, '#E9FF8A', a * 0.7); g.fillStyle = rgba('#F6FFC8', a); g.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
  }
}

/** The garden on a canvas in `host`. show(entries, catOf, today) draws it; point(clientX, clientY) gives the plant there. */
export function createGarden(host, { still = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'garden-canvas';
  host.replaceChildren(canvas);
  const g = canvas.getContext('2d');
  const rnd = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const stars = Array.from({ length: 40 }, (_, i) => ({ x: rnd(i) * GW, y: rnd(i + 99) * (TOP - 30), r: rnd(i + 7) < 0.2 ? 1.6 : 1, p: rnd(i + 3) * 6 }));
  const flies = Array.from({ length: 12 }, (_, i) => ({ x: rnd(i + 200) * GW, y: TOP + 10 + rnd(i + 300) * 80, s: 0.4 + rnd(i + 400) * 0.6, p: rnd(i + 500) * 6 }));
  let items = [], raf = 0, last = 0, t = 0, scale = 1, quiet = still, chosen = null, hourFor = () => new Date().getHours() + new Date().getMinutes() / 60;

  function resize() {
    const w = host.clientWidth || GW, dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    scale = (w / GW) * dpr;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round((w * GH / GW) * dpr);
    canvas.style.width = `${w}px`; canvas.style.height = `${(w * GH) / GW}px`;
  }
  function draw() { g.setTransform(scale, 0, 0, scale, 0, 0); paint(g, items, t, hourFor(), chosen, stars, flies); }
  function frame(now) {
    t += last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    draw(); raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !quiet && host.isConnected && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  // Only move while the garden is on screen.
  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([e]) => { if (e.isIntersecting) start(); else stop(); }) : null;
  io?.observe(host);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { resize(); draw(); }) : null;
  ro?.observe(host);

  return {
    show(entries, catOf, today) {
      items = layout(entries, catOf, today);
      if (chosen) chosen = items.find((i) => i.d === chosen.d && i.id === chosen.id && Math.abs(i.x - chosen.x) < 0.01) || null;
      resize(); draw(); if (!io) start();
    },
    setStill(on) { quiet = on; if (on) { stop(); draw(); } else start(); },
    /** The plant at a point on the screen (or null), now marked. */
    point(clientX, clientY, pick) {
      const r = canvas.getBoundingClientRect();
      const x = ((clientX - r.left) / r.width) * GW, y = ((clientY - r.top) / r.height) * GH;
      chosen = pick(items, x, y);
      draw();
      return chosen;
    },
    /** For testing pictures: draw at a fixed hour. */
    setHour(h) { hourFor = () => h; draw(); },
    stop,
  };
}
