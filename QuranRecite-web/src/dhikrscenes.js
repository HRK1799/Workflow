// The Dhikr tab's scenes: small animated pictures that answer each count. Drawn on a canvas for this app (no images):
// a tasbeeh whose beads slide along the string, fish that come to eat, a stone that cracks until it breaks open, a
// tree that grows, and more. Each count gets an answer at once (motion, a spark, "+1"); the picture as a whole shows
// how far the count has come. With animations off, or when the phone asks for less motion, the picture still
// changes but without moving.
//
// A scene is { init(info), tap(info, fx, at), update(dt, t), draw(g, t) }. info: { f: 0 to 1 through the current
// step, count: counts this round (and beyond, when you keep going), done, extra }.

export const W = 300;
export const H = 250;
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;
const easeOutBack = (t) => { const c = 1.70158; const x = clamp(t) - 1; return 1 + (c + 1) * x ** 3 + c * x ** 2; };
const easeOutBounce = (t) => {
  let x = clamp(t);
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
};
const seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = Math.random;
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

/** How many of `pieces` are shown at fraction f (0 to 1). */
export const litCount = (f, pieces) => Math.max(0, Math.min(pieces, Math.floor(f * pieces + 1e-9)));

// ---- Drawing helpers ----
function sky(g, top, bottom, h = H) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(0, 0, W, h);
}
function glow(g, x, y, r, color, a = 1) {
  if (r <= 0 || a <= 0) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
function star4(g, x, y, s) {
  g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s);
  g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill();
}
function cloud(g, x, y, s, color) {
  g.fillStyle = color; g.beginPath();
  g.ellipse(x, y, 34 * s, 15 * s, 0, 0, TAU); g.arc(x - 13 * s, y - 8 * s, 15 * s, 0, TAU); g.arc(x + 12 * s, y - 12 * s, 18 * s, 0, TAU);
  g.fill();
}
/** A sweep of light across the picture, for a finished count. */
function shine(g, t, t0) {
  const k = (t - t0) / 1.2;
  if (k < 0 || k > 1) return;
  const x = lerp(-120, W + 120, easeOut(k));
  const gr = g.createLinearGradient(x - 60, 0, x + 60, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
}

// ---- Effects shared by all scenes: particles, rings, floating text, shake and flash ----
class FX {
  constructor() { this.p = []; this.rings = []; this.texts = []; this.shake = 0; this.flash = 0; }
  burst(x, y, o = {}) {
    const n = o.n ?? 10;
    for (let i = 0; i < n; i += 1) {
      const a = (o.dir ?? -Math.PI / 2) + (R() - 0.5) * (o.spread ?? TAU);
      const s = (o.speed ?? 80) * (0.4 + R() * 0.8);
      const life = (o.life ?? 0.8) * (0.6 + R() * 0.6);
      const size = (o.size ?? 3) * (0.6 + R() * 0.8);
      this.p.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size, g: o.gravity ?? 140, drag: o.drag ?? 1.2,
        color: Array.isArray(o.color) ? o.color[i % o.color.length] : (o.color ?? '#FFFFFF'), shape: o.shape ?? 'dot',
        rot: R() * TAU, vr: (R() - 0.5) * 10,
        pts: o.shape === 'chunk' ? [...Array(5)].map((_, k) => { const aa = (k / 5) * TAU + R() * 0.6; const r = size * (0.6 + R() * 0.5); return [Math.cos(aa) * r, Math.sin(aa) * r]; }) : null });
    }
  }
  ring(x, y, o = {}) { this.rings.push({ x, y, r0: o.r0 ?? 3, r1: o.r ?? 36, life: o.life ?? 0.6, max: o.life ?? 0.6, color: o.color ?? '#FFFFFF', w: o.w ?? 2, sy: o.sy ?? 1 }); }
  text(x, y, s, color = '#FFFFFF') { this.texts.push({ x, y, s, color, life: 0.9, max: 0.9 }); }
  update(dt) {
    for (const p of this.p) {
      p.vx *= 1 - Math.min(1, p.drag * dt); p.vy *= 1 - Math.min(1, p.drag * dt); p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt;
    }
    this.p = this.p.filter((p) => p.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const s of this.texts) { s.life -= dt; s.y -= 34 * dt; }
    this.texts = this.texts.filter((s) => s.life > 0);
    this.shake *= Math.exp(-dt * 14); if (this.shake < 0.1) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt * 3);
  }
  draw(g) {
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      g.strokeStyle = rgba(r.color, (1 - k) * 0.8); g.lineWidth = r.w * (1 - k * 0.6);
      g.beginPath(); g.ellipse(r.x, r.y, lerp(r.r0, r.r1, easeOut(k)), lerp(r.r0, r.r1, easeOut(k)) * r.sy, 0, 0, TAU); g.stroke();
    }
    for (const p of this.p) {
      const a = clamp(p.life / p.max * 1.5);
      g.globalAlpha = a; g.fillStyle = p.color; g.strokeStyle = p.color;
      if (p.shape === 'spark') {
        g.lineWidth = p.size * 0.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); g.stroke();
      } else if (p.shape === 'star') {
        star4(g, p.x, p.y, p.size * 1.6);
      } else if (p.shape === 'leaf' || p.shape === 'petal') {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.beginPath(); g.ellipse(0, 0, p.size * 1.4, p.size * 0.7, 0, 0, TAU); g.fill(); g.restore();
      } else if (p.shape === 'chunk') {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); poly(g, p.pts); g.fill(); g.restore();
      } else if (p.shape === 'bubble') {
        g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, p.size, 0, TAU); g.stroke();
      } else {
        g.beginPath(); g.arc(p.x, p.y, p.size, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const s of this.texts) {
      const k = 1 - s.life / s.max;
      g.globalAlpha = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      g.font = `700 ${Math.round(18 + (k < 0.15 ? k * 30 : 4))}px system-ui, -apple-system, sans-serif`;
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.25)'; g.strokeText(s.s, s.x, s.y);
      g.fillStyle = s.color; g.fillText(s.s, s.x, s.y);
    }
    g.globalAlpha = 1;
  }
}

// =====================================================================================================================
// Scenes
// =====================================================================================================================
const SCENES = {};

// ---- Tasbeeh: 33 beads on a loop of string; each count slides one bead across the gap ----
SCENES.beads = {
  name: 'Tasbeeh', make() {
    const N = 33, cx = 150, cy = 112, rx = 100, ry = 86, br = 7.2;
    const da = 0.152, A0 = Math.PI / 2 + 0.26, A1 = Math.PI / 2 + TAU - 0.26;
    const beads = [...Array(N)].map(() => ({ a: A1, from: A1, to: A1, t0: 0, dur: 0.3, ease: easeOutBack }));
    let k = 0, now = 0, sway = 0, swayV = 0;
    const target = (i, kk) => (i < kk ? A0 + i * da + da / 2 : A1 - (N - 1 - i) * da - da / 2);
    const pos = (a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    const shown = (info) => (info.count <= 0 ? 0 : ((info.count - 1) % N) + 1);
    return {
      init(info) { k = shown(info); beads.forEach((b, i) => { b.a = b.from = b.to = target(i, k); b.t0 = -9; }); },
      tap(info, fx) {
        const nk = shown(info);
        if (nk < k) { // round complete: all beads go back, one after another, and the first moves on
          beads.forEach((b, i) => { b.from = b.a; b.to = target(i, nk); b.t0 = now + (N - i) * 0.012; b.dur = 0.45; b.ease = easeOut; });
          fx.ring(cx, cy, { r: 120, color: '#F6D58E', life: 0.9, w: 3 });
        } else {
          for (let i = 0; i < N; i += 1) {
            const to = target(i, nk);
            if (Math.abs(to - beads[i].to) > 1e-6) { const b = beads[i]; b.from = b.a; b.to = to; b.t0 = now; b.dur = 0.26; b.ease = easeOutBack; }
          }
          const [x, y] = pos(target(nk - 1, nk));
          fx.burst(x, y, { n: 6, color: ['#FFE3A3', '#FFFFFF'], speed: 60, size: 1.8, life: 0.45, gravity: 40, shape: 'spark' });
        }
        k = nk; swayV += 0.9;
      },
      update(dt, t) {
        now = t;
        for (const b of beads) { const q = (t - b.t0) / b.dur; b.a = q >= 1 ? b.to : q < 0 ? b.from : lerp(b.from, b.to, b.ease(q)); }
        swayV += (-sway * 30 - swayV * 4) * dt; sway += swayV * dt;
      },
      draw(g, t) {
        sky(g, '#FFF6E8', '#F1DDBF');
        glow(g, cx, cy, 150, '#FFFFFF', 0.5);
        g.save(); g.translate(cx, 20); g.rotate(Math.sin(t * 0.8) * 0.012 + sway * 0.02); g.translate(-cx, -20);
        // String and the head bead with its tassel.
        g.strokeStyle = '#8A6239'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.stroke();
        const [hx, hy] = pos(Math.PI / 2);
        const wag = Math.sin(t * 1.6) * 0.06 + sway * 0.05;
        g.save(); g.translate(hx, hy); g.rotate(wag);
        for (let i = -4; i <= 4; i += 1) { g.strokeStyle = i % 2 ? '#B8743A' : '#9C5E2C'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 14); g.quadraticCurveTo(i * 1.5, 30, i * 2.4, 44); g.stroke(); }
        g.fillStyle = '#7A4A22'; rrect(g, -5, 10, 10, 8, 3); g.fill();
        const hg = g.createRadialGradient(-3, -4, 1, 0, 0, 12); hg.addColorStop(0, '#F3C887'); hg.addColorStop(1, '#8F5524');
        g.fillStyle = hg; g.beginPath(); g.ellipse(0, 2, 8, 11, 0, 0, TAU); g.fill();
        g.restore();
        for (const b of beads) {
          const [x, y] = pos(b.a);
          g.fillStyle = 'rgba(60,35,10,0.18)'; g.beginPath(); g.arc(x + 1.5, y + 2.2, br, 0, TAU); g.fill();
          const bg = g.createRadialGradient(x - br * 0.35, y - br * 0.4, 1, x, y, br);
          bg.addColorStop(0, '#FBE0A8'); bg.addColorStop(0.45, '#D9A05A'); bg.addColorStop(1, '#8C5320');
          g.fillStyle = bg; g.beginPath(); g.arc(x, y, br, 0, TAU); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(x - br * 0.35, y - br * 0.4, br * 0.28, 0, TAU); g.fill();
        }
        g.restore();
      },
    };
  },
};

// ---- Feed the fish: each count drops food into the pond; the fish come to eat, and more fish join ----
SCENES.fish = {
  name: 'Feed the fish', make() {
    const rand = seeded(4);
    const weeds = [...Array(7)].map((_, i) => ({ x: 18 + i * 44 + rand() * 18, h: 40 + rand() * 50, c: rand() > 0.5 ? '#2F8F5B' : '#3FA36A' }));
    const stones = [...Array(9)].map(() => ({ x: rand() * W, r: 5 + rand() * 9, c: ['#C9B48E', '#A99A7B', '#D8C8A6'][Math.floor(rand() * 3)] }));
    const COLORS = [['#FF8A3D', '#FFC46B'], ['#F25F4C', '#FFD3B0'], ['#FFFFFF', '#FF7A45'], ['#FFC93C', '#FFF1B8'], ['#FF6F91', '#FFD0DC']];
    let fish = [], food = [], bubbles = [], now = 0, want = 2, golden = false;
    const newFish = (enter) => {
      const c = COLORS[fish.length % COLORS.length], left = R() > 0.5;
      return { x: enter ? (left ? -20 : W + 20) : 40 + R() * 220, y: 70 + R() * 120, vx: 0, vy: 0, size: 11 + R() * 4, c, phase: R() * TAU,
        tx: 60 + R() * 180, ty: 70 + R() * 120, retarget: 0, pop: 0, gold: false };
    };
    const wanted = (info) => 3 + Math.round(clamp(info.f) * 9);
    return {
      init(info) {
        want = wanted(info); fish = [...Array(want)].map(() => newFish(false)); food = [];
        golden = info.done; if (golden) { const f = newFish(false); f.gold = true; f.size = 14; fish.push(f); }
      },
      tap(info, fx, at) {
        const x = at ? clamp(at.x, 30, 270) : 60 + R() * 180;
        for (let i = 0; i < 3; i += 1) food.push({ x: x + (R() - 0.5) * 24, y: 38 + R() * 4, vy: 14 + R() * 10, ph: R() * TAU, life: 9 });
        fx.ring(x, 38, { r: 22, sy: 0.3, color: '#E6FBFF', life: 0.7 });
        fx.burst(x, 38, { n: 6, color: '#E6FBFF', speed: 50, size: 1.6, gravity: 160, life: 0.5, dir: -Math.PI / 2, spread: 1.6 });
        const w = wanted(info);
        while (fish.length < w + (golden ? 1 : 0)) { const f = newFish(true); fish.push(f); fx.burst(f.x < 0 ? 20 : W - 20, f.y, { n: 8, color: '#FFF4B8', shape: 'star', speed: 40, gravity: 0, life: 0.8 }); }
        if (info.done && !golden) {
          golden = true; const f = newFish(true); f.gold = true; f.size = 14; f.c = ['#FFD34D', '#FFF6CF']; fish.push(f);
        }
      },
      update(dt, t) {
        now = t;
        for (const p of food) { p.ph += dt * 3; if (p.y < 214) { p.y += p.vy * dt; p.x += Math.sin(p.ph) * 6 * dt; } else p.life -= dt; }
        food = food.filter((p) => p.life > 0);
        for (const f of fish) {
          let tx = f.tx, ty = f.ty, speed = 34;
          let best = null, bd = 1e9;
          for (const p of food) { const d = (p.x - f.x) ** 2 + (p.y - f.y) ** 2; if (d < bd) { bd = d; best = p; } }
          if (best && bd < 160 ** 2) { tx = best.x; ty = best.y; speed = 95; }
          else if ((f.retarget -= dt) < 0 || (Math.abs(f.tx - f.x) < 10 && Math.abs(f.ty - f.y) < 10)) { f.tx = 30 + R() * 240; f.ty = 60 + R() * 140; f.retarget = 2 + R() * 3; }
          const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy) || 1;
          f.vx += (dx / d * speed - f.vx) * dt * 2.4; f.vy += (dy / d * speed * 0.7 - f.vy) * dt * 2.4;
          for (const o of fish) { if (o === f) continue; const ox = f.x - o.x, oy = f.y - o.y, od = Math.hypot(ox, oy); if (od > 0 && od < 22) { f.vx += (ox / od) * 60 * dt; f.vy += (oy / od) * 60 * dt; } }
          f.x += f.vx * dt; f.y += f.vy * dt; f.y = clamp(f.y, 52, 212);
          f.phase += dt * (4 + Math.hypot(f.vx, f.vy) * 0.08); f.pop = Math.max(0, f.pop - dt * 3);
          if (best && Math.hypot(best.x - f.x, best.y - f.y) < f.size * 0.9) {
            food.splice(food.indexOf(best), 1); f.pop = 1; f.size = Math.min(19, f.size + 0.12);
            bubbles.push({ x: f.x + Math.sign(f.vx || 1) * f.size, y: f.y - 3, r: 2, vy: 30 });
          }
        }
        if (R() < dt * 1.5) bubbles.push({ x: weeds[Math.floor(R() * weeds.length)].x, y: 220, r: 1.5 + R() * 2.5, vy: 20 + R() * 20 });
        for (const b of bubbles) { b.y -= b.vy * dt; b.x += Math.sin(t * 3 + b.y * 0.1) * 0.3; }
        bubbles = bubbles.filter((b) => b.y > 36);
      },
      draw(g, t) {
        sky(g, '#BDEBFA', '#BDEBFA', 40);
        const wg = g.createLinearGradient(0, 36, 0, H); wg.addColorStop(0, '#5CC3E0'); wg.addColorStop(1, '#1C6A8C');
        g.fillStyle = wg; g.fillRect(0, 36, W, H);
        // Light from the surface.
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 5; i += 1) {
          const x = 30 + i * 62 + Math.sin(t * 0.5 + i) * 12;
          const lg = g.createLinearGradient(0, 36, 0, 220); lg.addColorStop(0, 'rgba(255,255,255,0.16)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = lg; poly(g, [[x - 8, 36], [x + 10, 36], [x + 40, 220], [x - 6, 220]]); g.fill();
        }
        g.restore();
        // Surface waves.
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.beginPath();
        for (let x = 0; x <= W; x += 6) g.lineTo(x, 37 + Math.sin(x * 0.06 + t * 2) * 1.6);
        g.stroke();
        // Sand, stones and weed.
        g.fillStyle = '#E8D3A2'; g.beginPath(); g.moveTo(0, 222); for (let x = 0; x <= W; x += 20) g.lineTo(x, 218 + Math.sin(x * 0.05) * 4); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        for (const s of stones) { g.fillStyle = s.c; g.beginPath(); g.ellipse(s.x, 226, s.r, s.r * 0.6, 0, 0, TAU); g.fill(); }
        for (const w of weeds) {
          g.strokeStyle = w.c; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(w.x, 224);
          for (let k = 1; k <= 6; k += 1) g.lineTo(w.x + Math.sin(t * 1.4 + k * 0.7 + w.x) * k * 1.6, 224 - (w.h * k) / 6);
          g.stroke();
        }
        for (const p of food) { g.fillStyle = '#8B5A2B'; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, TAU); g.fill(); }
        for (const f of fish) {
          const dir = f.vx < 0 ? -1 : 1, s = f.size * (1 + f.pop * 0.18);
          g.save(); g.translate(f.x, f.y); g.scale(dir, 1); g.rotate(clamp(f.vy / 120, -0.4, 0.4));
          if (f.gold) glow(g, 0, 0, s * 3, '#FFE27A', 0.5);
          const wag = Math.sin(f.phase) * 0.5;
          g.fillStyle = f.c[0];
          g.save(); g.translate(-s * 0.9, 0); g.rotate(wag); g.beginPath(); g.moveTo(0, 0); g.lineTo(-s * 0.9, -s * 0.6); g.quadraticCurveTo(-s * 0.6, 0, -s * 0.9, s * 0.6); g.closePath(); g.fill(); g.restore();
          g.beginPath(); g.moveTo(-s * 0.2, -s * 0.5); g.quadraticCurveTo(s * 0.1, -s * 1.1, s * 0.4, -s * 0.45); g.fill();
          const bg = g.createLinearGradient(0, -s * 0.6, 0, s * 0.6); bg.addColorStop(0, f.c[0]); bg.addColorStop(1, f.c[1]);
          g.fillStyle = bg; g.beginPath(); g.ellipse(0, 0, s, s * 0.58, 0, 0, TAU); g.fill();
          if (f.c[0] === '#FFFFFF') { g.fillStyle = '#FF7A45'; g.beginPath(); g.ellipse(-s * 0.1, -s * 0.15, s * 0.35, s * 0.25, 0.4, 0, TAU); g.fill(); }
          g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.55, -s * 0.12, s * 0.17, 0, TAU); g.fill();
          g.fillStyle = '#1B2B34'; g.beginPath(); g.arc(s * 0.6, -s * 0.12, s * 0.09, 0, TAU); g.fill();
          g.restore();
        }
        g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1;
        for (const b of bubbles) { g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.stroke(); }
      },
    };
  },
};

// ---- Break the stone: each count strikes it; cracks spread and light shows through, until it breaks open ----
SCENES.stone = {
  name: 'Break the stone', make() {
    const rand = seeded(12), cx = 150, cy = 138;
    const rock = [...Array(13)].map((_, i) => { const a = (i / 13) * TAU; const r = 82 + (rand() - 0.5) * 22; return [cx + Math.cos(a) * r * 1.08, cy + Math.sin(a) * r * 0.82]; });
    const inside = (x, y) => ((x - cx) / 84) ** 2 + ((y - cy) / 64) ** 2 < 1;
    const segs = [];
    const grow = (x, y, a, depth) => {
      for (let s = 0; s < 4 && segs.length < 40; s += 1) {
        const len = 9 + rand() * 9; const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
        if (!inside(nx, ny)) return;
        segs.push([x, y, nx, ny]); x = nx; y = ny; a += (rand() - 0.5) * 0.9;
        if (depth < 2 && rand() < 0.35) grow(x, y, a + (rand() > 0.5 ? 0.9 : -0.9), depth + 1);
      }
    };
    for (let i = 0; i < 7; i += 1) grow(cx + (rand() - 0.5) * 30, cy + (rand() - 0.5) * 20, rand() * TAU, 0);
    let shown = 0, anim = 0, now = 0, broken = false, brokeAt = -9, light = 0;
    const count = (f) => Math.round(clamp(f) * segs.length);
    return {
      init(info) { shown = count(info.f); anim = 1; broken = info.done; light = info.f; brokeAt = -9; },
      tap(info, fx) {
        const n = count(info.f);
        const seg = segs[Math.max(0, Math.min(segs.length - 1, n - 1))];
        const hx = seg ? seg[2] : cx, hy = seg ? seg[3] : cy;
        if (!broken) {
          fx.shake = 7; anim = 0;
          fx.burst(hx, hy, { n: 7, shape: 'chunk', color: ['#8E8A84', '#6F6A63', '#A7A29A'], speed: 130, size: 3.4, gravity: 420, life: 0.9, dir: -Math.PI / 2, spread: 2.4 });
          fx.burst(hx, hy, { n: 8, color: '#E8E1D5', speed: 40, size: 3, gravity: -10, life: 0.9, drag: 2 });
          fx.burst(hx, hy, { n: 5, shape: 'spark', color: '#FFF3C4', speed: 160, size: 2, gravity: 0, life: 0.25 });
          fx.ring(hx, hy, { r: 18, color: '#FFFFFF', life: 0.3 });
        }
        shown = n;
        if (info.done && !broken) {
          broken = true; brokeAt = now; fx.shake = 14; fx.flash = 0.9;
          for (let i = 0; i < 12; i += 1) {
            const a = (i / 12) * TAU;
            fx.burst(cx + Math.cos(a) * 40, cy + Math.sin(a) * 30, { n: 1, shape: 'chunk', color: ['#7D7871', '#948F87', '#6A655E'], speed: 260, size: 14, gravity: 520, life: 1.6, dir: a, spread: 0.5, drag: 0.4 });
          }
          fx.burst(cx, cy, { n: 24, shape: 'star', color: ['#FFE38A', '#FFFFFF'], speed: 150, size: 2.4, gravity: 20, life: 1.3 });
        }
      },
      update(dt, t) { now = t; anim = Math.min(1, anim + dt / 0.12); light += (shown / segs.length - light) * dt * 3; },
      draw(g, t) {
        sky(g, '#E9E3D8', '#CFC5B4');
        g.fillStyle = '#B9AD98'; g.beginPath(); g.ellipse(cx, 222, 120, 16, 0, 0, TAU); g.fill();
        const k = broken ? easeOut((t - brokeAt) / 0.8) : 0;
        if (broken) {
          // What was inside: a light, with the rock's pieces around it.
          glow(g, cx, cy, 30 + 90 * k, '#FFE59A', 0.9);
          g.save(); g.translate(cx, cy - 6 * k); g.rotate(t * 0.3);
          for (let i = 0; i < 12; i += 1) { g.rotate(TAU / 12); g.fillStyle = 'rgba(255,236,170,0.35)'; poly(g, [[0, -6], [70 * k, -2], [70 * k, 2], [0, 6]]); g.fill(); }
          g.restore();
          const gem = [[cx, cy - 26], [cx + 20, cy - 8], [cx, cy + 22], [cx - 20, cy - 8]].map(([x, y]) => [x, y - 6 * k]);
          const gg = g.createLinearGradient(cx - 20, cy - 26, cx + 20, cy + 22); gg.addColorStop(0, '#FFFFFF'); gg.addColorStop(0.5, '#FFE58A'); gg.addColorStop(1, '#E0A526');
          g.fillStyle = gg; poly(g, gem); g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(gem[0][0], gem[0][1]); g.lineTo(gem[2][0], gem[2][1]); g.moveTo(gem[1][0], gem[1][1]); g.lineTo(gem[3][0], gem[3][1]); g.stroke();
          for (let i = 0; i < 7; i += 1) { const a = (i / 7) * TAU + 0.4; g.fillStyle = i % 2 ? '#8E8A84' : '#77726B'; poly(g, [[cx + Math.cos(a) * 92, 214], [cx + Math.cos(a) * 92 + 16, 206 - i % 3 * 4], [cx + Math.cos(a) * 92 + 26, 216]]); g.fill(); }
          return;
        }
        const rg = g.createRadialGradient(cx - 30, cy - 40, 10, cx, cy, 100); rg.addColorStop(0, '#B7B2AA'); rg.addColorStop(1, '#6B665F');
        g.fillStyle = rg; poly(g, rock); g.fill();
        g.strokeStyle = 'rgba(40,36,32,0.35)'; g.lineWidth = 2; poly(g, rock); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(rock[8][0] + 10, rock[8][1] + 10); g.lineTo(cx - 10, cy - 20); g.lineTo(rock[11][0] - 6, rock[11][1] + 8); g.stroke();
        const draw = (w, color, a) => {
          g.strokeStyle = color; g.globalAlpha = a; g.lineWidth = w; g.lineCap = 'round'; g.beginPath();
          for (let i = 0; i < shown; i += 1) {
            const [x1, y1, x2, y2] = segs[i]; const q = i === shown - 1 ? anim : 1;
            g.moveTo(x1, y1); g.lineTo(lerp(x1, x2, q), lerp(y1, y2, q));
          }
          g.stroke(); g.globalAlpha = 1;
        };
        if (light > 0.3) draw(7, '#FFD76A', clamp((light - 0.3) * 1.2) * (0.6 + Math.sin(t * 3) * 0.1));
        draw(2.4, '#2A2622', 1);
        if (light > 0.3) draw(1, '#FFF1B8', clamp((light - 0.3) * 1.4));
      },
    };
  },
};

// ---- A tree that grows with your count, leaves and then blossoms ----
SCENES.garden = {
  name: 'Growing tree', make() {
    const rand = seeded(9), branches = [], tips = [];
    const add = (x, y, a, len, d, parent) => {
      const b = { x, y, a, len, d, parent, ex: x + Math.cos(a) * len, ey: y + Math.sin(a) * len };
      branches.push(b);
      if (d >= 6) { tips.push(b); return; }
      const n = d < 2 ? 2 : rand() > 0.3 ? 2 : 1;
      for (let i = 0; i < n; i += 1) add(b.ex, b.ey, a + (n === 1 ? (rand() - 0.5) * 0.6 : (i ? 1 : -1) * (0.3 + rand() * 0.35)), len * (0.72 + rand() * 0.1), d + 1, b);
    };
    add(150, 226, -Math.PI / 2, 52, 0, null);
    tips.forEach((t, i) => { t.order = rand(); t.flower = i % 3 === 0; });
    let G = 0, target = 0, sway = 0, swayV = 0, petals = [], done = false;
    return {
      init(info) { G = target = clamp(info.f); done = info.done; },
      tap(info, fx) {
        target = clamp(info.f); swayV += 1.2;
        const tip = tips[Math.floor(R() * tips.length)];
        const show = G > 0.55 ? tip : branches[Math.min(branches.length - 1, Math.floor(G * 7) * 2)];
        fx.burst(show.ex, show.ey, { n: 6, shape: 'leaf', color: ['#6CC070', '#9BDB7A'], speed: 50, size: 3, gravity: 40, life: 0.9 });
        if (info.done && !done) { done = true; fx.burst(150, 120, { n: 30, shape: 'petal', color: ['#FFB7C9', '#FFFFFF', '#FF8FB1'], speed: 120, size: 3, gravity: 30, life: 1.8 }); }
      },
      update(dt, t) {
        G += (target - G) * Math.min(1, dt * 3.5);
        swayV += (-sway * 25 - swayV * 3) * dt; sway += swayV * dt;
        if (done && R() < dt * 4) petals.push({ x: 60 + R() * 180, y: 60 + R() * 60, vx: 10 + R() * 10, vy: 14 + R() * 10, r: R() * TAU, life: 6 });
        for (const p of petals) { p.x += (p.vx + Math.sin(t * 2 + p.y * 0.05) * 10) * dt; p.y += p.vy * dt; p.r += dt * 2; p.life -= dt; }
        petals = petals.filter((p) => p.life > 0 && p.y < 230);
      },
      draw(g, t) {
        sky(g, '#E3F4FF', '#F5FBF0');
        glow(g, 250, 40, 60, '#FFF1B0', 0.8);
        g.fillStyle = '#A8DB8F'; g.beginPath(); g.moveTo(0, 214); g.quadraticCurveTo(150, 196, W, 214); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        g.fillStyle = '#86C76E'; g.beginPath(); g.moveTo(0, 232); g.quadraticCurveTo(150, 218, W, 232); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        const g7 = G * 7.6;
        const wind = Math.sin(t * 0.9) * 0.02 + sway * 0.03;
        const pos = new Map();
        for (const b of branches) {
          const grow = clamp(g7 - b.d);
          if (grow <= 0) continue;
          const [px, py] = b.parent ? pos.get(b.parent) : [b.x, b.y];
          const a = b.a + wind * b.d;
          const ex = px + Math.cos(a) * b.len * grow, ey = py + Math.sin(a) * b.len * grow;
          pos.set(b, [ex, ey]);
          g.strokeStyle = b.d < 3 ? '#7A5230' : '#8E6440'; g.lineWidth = Math.max(1.2, 9 - b.d * 1.4); g.lineCap = 'round';
          g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey); g.stroke();
          if (b.d >= 2 && grow >= 1 && b.d < 6) {
            g.fillStyle = b.d % 2 ? '#6CC070' : '#58B36F';
            const ls = 3.2 + b.d * 0.3;
            g.beginPath(); g.ellipse(ex + 3, ey - 1, ls * 1.3, ls * 0.7, a + 0.9, 0, TAU); g.fill();
            g.beginPath(); g.ellipse(ex - 3, ey - 1, ls * 1.3, ls * 0.7, a - 0.9, 0, TAU); g.fill();
          }
        }
        for (const tp of tips) {
          if (!pos.has(tp)) continue;
          const leaf = clamp((G - 0.62 - tp.order * 0.25) * 8);
          if (leaf <= 0) continue;
          const [x, y] = pos.get(tp);
          g.fillStyle = tp.order > 0.5 ? '#4FAE5E' : '#6CC070';
          for (let k = 0; k < 3; k += 1) { g.beginPath(); g.ellipse(x + (k - 1) * 5, y + (k % 2) * 3, 7 * easeOutBack(leaf), 4.5 * easeOutBack(leaf), (k - 1) * 0.6, 0, TAU); g.fill(); }
          const bloom = clamp((G - 0.9) * 12);
          if (tp.flower && bloom > 0) {
            g.fillStyle = '#FFB7C9';
            for (let k = 0; k < 5; k += 1) { const a = (k / 5) * TAU; g.beginPath(); g.arc(x + Math.cos(a) * 3.4 * bloom, y - 3 + Math.sin(a) * 3.4 * bloom, 2.6 * bloom, 0, TAU); g.fill(); }
            g.fillStyle = '#FFD45E'; g.beginPath(); g.arc(x, y - 3, 1.8 * bloom, 0, TAU); g.fill();
          }
        }
        g.fillStyle = '#FFB7C9';
        for (const p of petals) { g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.beginPath(); g.ellipse(0, 0, 3.4, 1.8, 0, 0, TAU); g.fill(); g.restore(); }
      },
    };
  },
};

// ---- Sky lanterns: each count sends a lantern up into the evening sky, where it stays ----
SCENES.lanterns = {
  name: 'Sky lanterns', make() {
    const rand = seeded(31), N = 30;
    const slots = [...Array(N)].map(() => ({ x: 20 + rand() * 260, y: 18 + rand() * 120, ph: rand() * TAU }))
      .map((s) => ({ ...s, s: 4 + (s.y / 140) * 4 }));
    let lit = 0, flights = [];
    return {
      init(info) { lit = litCount(info.f, N); flights = []; },
      tap(info, fx) {
        const n = litCount(info.f, N);
        if (n < lit) { lit = n; flights = []; }
        for (let i = lit; i < n; i += 1) { const x = 90 + R() * 120; flights.push({ i, x0: x, y0: 214, t: 0 }); fx.burst(x, 212, { n: 10, color: ['#FFD27A', '#FFB34D'], shape: 'spark', speed: 50, size: 1.6, gravity: -20, life: 0.6 }); }
        lit = Math.max(lit, n);
        if (info.extra) fx.burst(150, 80, { n: 10, shape: 'star', color: '#FFE3A3', speed: 60, gravity: 0, life: 0.9 });
      },
      update(dt) { for (const f of flights) f.t += dt / 2.2; flights = flights.filter((f) => f.t < 1); },
      draw(g, t) {
        const sg = g.createLinearGradient(0, 0, 0, 200); sg.addColorStop(0, '#1C1F4A'); sg.addColorStop(0.65, '#5B3D78'); sg.addColorStop(1, '#E58A6A');
        g.fillStyle = sg; g.fillRect(0, 0, W, 200);
        g.fillStyle = '#2B2350'; g.beginPath(); g.moveTo(0, 200); g.quadraticCurveTo(70, 176, 140, 196); g.quadraticCurveTo(220, 172, W, 194); g.lineTo(W, 204); g.lineTo(0, 204); g.fill();
        const wg = g.createLinearGradient(0, 200, 0, H); wg.addColorStop(0, '#3A2D63'); wg.addColorStop(1, '#1A1838'); g.fillStyle = wg; g.fillRect(0, 202, W, 48);
        const lantern = (x, y, s, flick, reflect) => {
          glow(g, x, y, s * 4.5, '#FFB54D', 0.55 * flick);
          const lg = g.createLinearGradient(x, y - s, x, y + s * 1.2); lg.addColorStop(0, '#FFE6A8'); lg.addColorStop(1, '#F08A2E');
          g.fillStyle = lg; poly(g, [[x - s * 0.8, y - s], [x + s * 0.8, y - s], [x + s * 0.6, y + s * 1.1], [x - s * 0.6, y + s * 1.1]]); g.fill();
          g.fillStyle = '#FFF6D6'; g.beginPath(); g.arc(x, y + s * 0.9, s * 0.22, 0, TAU); g.fill();
          if (reflect && y > 120) { g.globalAlpha = 0.25; g.fillStyle = '#FFB54D'; g.fillRect(x - s * 0.5, 404 - y, s, s * 2.4); g.globalAlpha = 1; }
        };
        for (let i = 0; i < lit; i += 1) {
          if (flights.some((f) => f.i === i)) continue;
          const s = slots[i]; lantern(s.x + Math.sin(t * 0.6 + s.ph) * 2, s.y + Math.sin(t * 0.8 + s.ph) * 1.5, s.s, 0.85 + Math.sin(t * 5 + s.ph) * 0.15, false);
        }
        for (const f of flights) {
          const s = slots[f.i], k = easeOut(f.t);
          const x = lerp(f.x0, s.x, k) + Math.sin(f.t * 9) * 6 * (1 - k), y = lerp(f.y0, s.y, k);
          lantern(x, y, lerp(8, s.s, k), 1, true);
        }
      },
    };
  },
};

// ---- A night sky: each count sends a shooting star that settles and joins the constellation ----
SCENES.stars = {
  name: 'Night sky', make() {
    const rand = seeded(21), N = 30;
    const bg = [...Array(70)].map(() => ({ x: rand() * W, y: rand() * 190, r: 0.4 + rand() * 0.9, ph: rand() * TAU }));
    const slots = [...Array(N)].map((_, i) => ({ x: 22 + (i / (N - 1)) * 256 + (rand() - 0.5) * 10, y: 120 + Math.sin(i * 0.7) * 50 - rand() * 30, s: 2.4 + rand() * 2.4, ph: rand() * TAU }));
    let lit = 0, flights = [], doneAt = -9, now = 0;
    return {
      init(info) { lit = litCount(info.f, N); flights = []; },
      tap(info, fx) {
        const n = litCount(info.f, N);
        if (n < lit) { lit = 0; flights = []; }
        for (let i = lit; i < n; i += 1) flights.push({ i, x0: slots[i].x + 120 + R() * 60, y0: -10, t: 0 });
        lit = Math.max(lit, n);
        if (info.done) { doneAt = now; fx.burst(150, 100, { n: 20, shape: 'star', color: ['#FFF2B8', '#FFFFFF'], speed: 90, gravity: 0, life: 1.2 }); }
        this.fx = fx;
      },
      update(dt, t) {
        now = t;
        for (const f of flights) {
          f.t += dt / 0.55;
          if (f.t >= 1 && !f.landed) { f.landed = true; const s = slots[f.i]; this.fx?.burst(s.x, s.y, { n: 6, shape: 'spark', color: '#FFF2B8', speed: 50, size: 1.4, gravity: 0, life: 0.4 }); this.fx?.ring(s.x, s.y, { r: 12, color: '#FFF2B8', life: 0.5, w: 1.5 }); }
        }
        flights = flights.filter((f) => f.t < 1.2);
      },
      draw(g, t) {
        sky(g, '#0B1030', '#24306A');
        for (const s of bg) { g.fillStyle = `rgba(255,255,255,${0.35 + Math.sin(t * 2 + s.ph) * 0.25})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); }
        g.fillStyle = '#F7E3A1'; g.beginPath(); g.arc(246, 44, 18, 0, TAU); g.fill();
        g.fillStyle = '#0F1438'; g.beginPath(); g.arc(254, 38, 16, 0, TAU); g.fill();
        const settled = (i) => i < lit && !flights.some((f) => f.i === i && f.t < 1);
        g.strokeStyle = 'rgba(255,242,184,0.35)'; g.lineWidth = 1; g.beginPath();
        for (let i = 1; i < lit; i += 1) if (settled(i) && settled(i - 1)) { g.moveTo(slots[i - 1].x, slots[i - 1].y); g.lineTo(slots[i].x, slots[i].y); }
        g.stroke();
        const bright = clamp(1 - (t - doneAt) / 1.5);
        for (let i = 0; i < lit; i += 1) {
          if (!settled(i)) continue;
          const s = slots[i]; const tw = 0.8 + Math.sin(t * 3 + s.ph) * 0.2;
          glow(g, s.x, s.y, s.s * 4 * (1 + bright), '#FFF2B8', 0.4 * tw);
          g.fillStyle = '#FFF6D0'; star4(g, s.x, s.y, s.s * tw * (1 + bright * 0.6));
        }
        for (const f of flights) {
          if (f.t >= 1) continue;
          const s = slots[f.i], k = easeOut(f.t), x = lerp(f.x0, s.x, k), y = lerp(f.y0, s.y, k);
          const tg = g.createLinearGradient(x, y, x + 40, y - 40); tg.addColorStop(0, 'rgba(255,248,214,0.9)'); tg.addColorStop(1, 'rgba(255,248,214,0)');
          g.strokeStyle = tg; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40, y - 40 * ((s.y - f.y0) / (s.x - f.x0 || 1) < 0 ? 1 : 1)); g.stroke();
          g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y, 2, 0, TAU); g.fill();
        }
        g.fillStyle = '#070A22'; g.beginPath(); g.moveTo(0, 214);
        g.quadraticCurveTo(60, 200, 110, 212); g.lineTo(130, 212); g.lineTo(130, 196); g.quadraticCurveTo(150, 170, 170, 196); g.lineTo(170, 212);
        g.lineTo(178, 212); g.lineTo(178, 176); g.lineTo(182, 168); g.lineTo(186, 176); g.lineTo(186, 212); g.quadraticCurveTo(250, 200, W, 212); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      },
    };
  },
};

// ---- Cool water: each count lets a drop fall into the jar, and it fills ----
SCENES.cool = {
  name: 'Filling the jar', make() {
    let level = 0, target = 0, drops = [], wave = 0;
    const jar = (g) => { g.beginPath(); g.moveTo(112, 64); g.lineTo(188, 64); g.quadraticCurveTo(186, 84, 204, 104); g.quadraticCurveTo(230, 140, 208, 196); g.quadraticCurveTo(196, 222, 150, 222); g.quadraticCurveTo(104, 222, 92, 196); g.quadraticCurveTo(70, 140, 96, 104); g.quadraticCurveTo(114, 84, 112, 64); g.closePath(); };
    const top = 92, bottom = 220;
    return {
      init(info) { level = target = clamp(info.f); drops = []; },
      tap(info) { target = clamp(info.f); drops.push({ x: 150 + (R() - 0.5) * 12, y: 0, vy: 40 }); if (info.f < level - 0.01) level = 0; },
      update(dt, t) {
        wave = Math.max(0, wave - dt * 1.5);
        for (const d of drops) {
          d.vy += 600 * dt; d.y += d.vy * dt;
          const surf = lerp(bottom, top, level);
          if (d.y >= surf - 2 && !d.hit) { d.hit = true; wave = 1; this.fx?.burst(d.x, surf, { n: 10, color: '#BEEBFF', speed: 90, size: 1.8, gravity: 320, life: 0.5, dir: -Math.PI / 2, spread: 2 }); this.fx?.ring(d.x, surf, { r: 26, sy: 0.25, color: '#E6FBFF', life: 0.6 }); }
        }
        drops = drops.filter((d) => !d.hit);
        if (!drops.length) level += (target - level) * Math.min(1, dt * 4);
        void t;
      },
      draw(g, t) {
        sky(g, '#E9F8FF', '#CDEBF5');
        g.fillStyle = '#E8D3A2'; g.fillRect(0, 222, W, 28);
        g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.ellipse(150, 224, 70, 7, 0, 0, TAU); g.fill();
        // The water, inside the jar.
        g.save(); jar(g); g.clip();
        const jg = g.createLinearGradient(80, 0, 220, 0); jg.addColorStop(0, '#E7F6FB'); jg.addColorStop(1, '#CFE8F1'); g.fillStyle = jg; g.fillRect(60, 60, 180, 170);
        const surf = lerp(bottom, top, level);
        const wg = g.createLinearGradient(0, surf, 0, bottom); wg.addColorStop(0, '#5CC6E6'); wg.addColorStop(1, '#1F7FA8');
        g.fillStyle = wg; g.beginPath(); g.moveTo(60, 230);
        for (let x = 60; x <= 240; x += 5) g.lineTo(x, surf + Math.sin(x * 0.12 + t * 4) * (1.2 + wave * 3));
        g.lineTo(240, 230); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(104, surf + 4, 6, Math.max(0, bottom - surf - 20));
        g.restore();
        g.strokeStyle = '#2E7F99'; g.lineWidth = 3.5; jar(g); g.stroke();
        g.fillStyle = '#2E7F99'; rrect(g, 106, 58, 88, 9, 4); g.fill();
        for (const d of drops) { g.fillStyle = '#4FB6D6'; g.beginPath(); g.moveTo(d.x, d.y - 9); g.quadraticCurveTo(d.x + 5, d.y, d.x, d.y + 4); g.quadraticCurveTo(d.x - 5, d.y, d.x, d.y - 9); g.fill(); }
        if (level > 0.98) { g.fillStyle = 'rgba(255,255,255,0.9)'; for (let i = 0; i < 4; i += 1) star4(g, 120 + i * 20, top + 8 + Math.sin(t * 2 + i) * 3, 2 + Math.sin(t * 4 + i) * 1.2); }
      },
    };
  },
};

// ---- A lamp whose light grows with your count ----
SCENES.light = {
  name: 'Lamp of light', make() {
    let L = 0, target = 0, pulse = 0, motes = [];
    return {
      init(info) { L = target = clamp(info.f); },
      tap(info, fx) { target = clamp(info.f); pulse = 1; fx.ring(150, 96, { r: 50 + target * 90, color: '#FFE08A', life: 0.8, w: 3 }); fx.burst(150, 92, { n: 6, shape: 'spark', color: '#FFE9A8', speed: 70, size: 1.6, gravity: -30, life: 0.6 }); },
      update(dt, t) {
        L += (target - L) * Math.min(1, dt * 3); pulse = Math.max(0, pulse - dt * 2.5);
        if (R() < dt * (1 + L * 8)) motes.push({ x: 150 + (R() - 0.5) * 120 * (0.4 + L), y: 200, vy: 12 + R() * 16, life: 4, ph: R() * TAU });
        for (const m of motes) { m.y -= m.vy * dt; m.x += Math.sin(t + m.ph) * 0.3; m.life -= dt; }
        motes = motes.filter((m) => m.life > 0);
      },
      draw(g, t) {
        g.globalAlpha = clamp(L * 2); sky(g, '#FFF4DC', '#F6E0B8'); g.globalAlpha = 1;
        g.globalAlpha = clamp(1 - L * 2); sky(g, '#3A2C24', '#241A15'); g.globalAlpha = 1;
        // The niche in the wall.
        g.fillStyle = L > 0.5 ? 'rgba(160,110,60,0.18)' : 'rgba(0,0,0,0.25)';
        g.beginPath(); g.moveTo(80, 230); g.lineTo(80, 90); g.quadraticCurveTo(80, 26, 150, 18); g.quadraticCurveTo(220, 26, 220, 90); g.lineTo(220, 230); g.fill();
        glow(g, 150, 92, 50 + L * 130 + pulse * 20, '#FFD77A', 0.55 + L * 0.35);
        g.save(); g.translate(150, 92); g.rotate(t * 0.1);
        const rays = Math.round(L * 24);
        for (let i = 0; i < rays; i += 1) { g.rotate(TAU / 24); g.fillStyle = 'rgba(255,226,140,0.25)'; poly(g, [[0, -3], [60 + L * 50, -1], [60 + L * 50, 1], [0, 3]]); g.fill(); }
        g.restore();
        // Lamp: a glass with a flame, on a stand.
        g.fillStyle = '#B47C2E'; poly(g, [[136, 126], [164, 126], [170, 200], [130, 200]]); g.fill();
        g.fillStyle = '#8E5F22'; rrect(g, 116, 200, 68, 10, 3); g.fill();
        g.fillStyle = '#C98F3A'; poly(g, [[118, 112], [182, 112], [172, 128], [128, 128]]); g.fill();
        const fl = 1 + pulse * 0.6 + L * 0.4, fx = Math.sin(t * 9) * 1.2;
        g.fillStyle = 'rgba(255,250,230,0.5)'; g.beginPath(); g.arc(150, 92, 24, 0, TAU); g.fill();
        g.strokeStyle = '#D9A441'; g.lineWidth = 2.5; g.beginPath(); g.arc(150, 92, 24, 0, TAU); g.stroke();
        g.fillStyle = '#F29B38'; g.beginPath(); g.moveTo(150 + fx, 92 - 16 * fl); g.quadraticCurveTo(158, 92, 150, 102); g.quadraticCurveTo(142, 92, 150 + fx, 92 - 16 * fl); g.fill();
        g.fillStyle = '#FFF3C4'; g.beginPath(); g.moveTo(150 + fx * 0.6, 92 - 9 * fl); g.quadraticCurveTo(154, 94, 150, 100); g.quadraticCurveTo(146, 94, 150 + fx * 0.6, 92 - 9 * fl); g.fill();
        for (const m of motes) { g.fillStyle = `rgba(255,236,170,${clamp(m.life / 4)})`; g.beginPath(); g.arc(m.x, m.y, 1.4, 0, TAU); g.fill(); }
      },
    };
  },
};

// ---- Clouds part: each count blows a cloud away; the sun comes out, then a rainbow ----
SCENES.relief = {
  name: 'Clouds part', make() {
    const spots = [[70, 78, 1.1], [150, 62, 1.2], [226, 84, 1], [100, 116, 1.1], [190, 112, 1.2], [46, 140, 0.9], [150, 146, 1.2], [246, 140, 0.9], [110, 176, 1], [200, 178, 1]];
    let blown = 0, moves = [], S = 0, target = 0, doneAt = -9, now = 0;
    return {
      init(info) { blown = litCount(info.f, spots.length); moves = []; S = target = clamp(info.f); },
      tap(info, fx) {
        const n = litCount(info.f, spots.length); target = clamp(info.f);
        if (n < blown) { blown = n; moves = []; }
        for (let i = blown; i < n; i += 1) {
          const [x, y] = spots[i]; const d = x < 150 ? -1 : 1; moves.push({ i, t: 0, d });
          fx.burst(x - d * 30, y, { n: 6, shape: 'spark', color: '#FFFFFF', speed: 160, size: 1.6, gravity: 0, life: 0.5, dir: d > 0 ? 0 : Math.PI, spread: 0.4 });
        }
        blown = Math.max(blown, n);
        if (info.done) doneAt = now;
      },
      update(dt, t) { now = t; S += (target - S) * Math.min(1, dt * 2.5); for (const m of moves) m.t += dt / 1.3; moves = moves.filter((m) => m.t < 1); },
      draw(g, t) {
        sky(g, '#8C99AA', '#B7C0CC');
        g.globalAlpha = S; sky(g, '#5BB4EE', '#CDEBFF'); g.globalAlpha = 1;
        g.save(); g.translate(150, 112); g.rotate(t * 0.15);
        for (let i = 0; i < 14; i += 1) { g.rotate(TAU / 14); g.fillStyle = `rgba(255,240,180,${0.25 * S})`; poly(g, [[0, -6], [190, -24], [190, 24], [0, 6]]); g.fill(); }
        g.restore();
        glow(g, 150, 112, 80, '#FFF3C4', 0.5 + S * 0.5);
        g.fillStyle = '#FFD45E'; g.beginPath(); g.arc(150, 112, 34, 0, TAU); g.fill();
        const rb = clamp((now - doneAt) / 1.5) * (doneAt > 0 ? 1 : 0) || (S > 0.999 ? 1 : 0);
        if (rb > 0) {
          ['#FF6B6B', '#FFB24D', '#FFE45E', '#7BD36B', '#5BB4EE', '#8F7BEA'].forEach((c, i) => {
            g.strokeStyle = rgba(c, 0.5 * rb); g.lineWidth = 6; g.beginPath(); g.arc(150, 250, 190 - i * 6, Math.PI, Math.PI + Math.PI * rb); g.stroke();
          });
        }
        spots.forEach(([x, y, s], i) => {
          const m = moves.find((q) => q.i === i);
          if (i < blown && !m) return;
          const k = m ? easeOut(m.t) : 0;
          g.globalAlpha = 1 - k;
          cloud(g, x + (m ? m.d * 200 * k : Math.sin(t * 0.4 + i) * 4), y, s, i % 2 ? '#9AA6B6' : '#AAB4C2');
          g.globalAlpha = 1;
        });
      },
    };
  },
};

// ---- Still water: the moon's reflection grows calm, fireflies come out ----
SCENES.calm = {
  name: 'Still water', make() {
    let S = 0, target = 0, flies = [];
    const want = (f) => Math.round(f * 14);
    return {
      init(info) { S = target = clamp(info.f); flies = [...Array(want(S))].map(() => ({ x: R() * W, y: 120 + R() * 90, ph: R() * TAU })); },
      tap(info, fx, at) {
        target = clamp(info.f);
        const x = at && at.y > 150 ? at.x : 60 + R() * 180, y = at && at.y > 150 ? at.y : 170 + R() * 40;
        fx.ring(x, y, { r: 40, sy: 0.28, color: '#BFD3F2', life: 1.4, w: 1.5 });
        fx.ring(x, y, { r: 22, sy: 0.28, color: '#BFD3F2', life: 1, w: 1.2 });
        while (flies.length < want(target)) { const f = { x: R() * W, y: 130 + R() * 80, ph: R() * TAU }; flies.push(f); fx.burst(f.x, f.y, { n: 4, color: '#E9FF9A', speed: 20, gravity: 0, size: 1.2, life: 0.6 }); }
      },
      update(dt, t) { S += (target - S) * Math.min(1, dt * 1.5); for (const f of flies) { f.x += Math.sin(t * 0.7 + f.ph) * 8 * dt; f.y += Math.cos(t * 0.9 + f.ph) * 6 * dt; } },
      draw(g, t) {
        sky(g, '#1A2848', '#41557F', 140);
        glow(g, 150, 60, 70, '#F4EBCF', 0.4);
        g.fillStyle = '#F4EBCF'; g.beginPath(); g.arc(150, 60, 22, 0, TAU); g.fill();
        g.fillStyle = '#16243F'; g.beginPath(); g.moveTo(0, 140); g.quadraticCurveTo(50, 118, 100, 132); g.quadraticCurveTo(170, 112, 230, 130); g.quadraticCurveTo(270, 120, W, 134); g.lineTo(W, 141); g.lineTo(0, 141); g.fill();
        const wg = g.createLinearGradient(0, 140, 0, H); wg.addColorStop(0, '#22355D'); wg.addColorStop(1, '#101B33'); g.fillStyle = wg; g.fillRect(0, 140, W, 110);
        const choppy = (1 - S) * 7 + 0.6;
        for (let i = 0; i < 16; i += 1) {
          const y = 146 + i * 5, w = 30 - i * 1.2 + (1 - S) * 10;
          g.fillStyle = `rgba(244,235,207,${0.5 - i * 0.025})`;
          g.fillRect(150 - w / 2 + Math.sin(t * 2 + i * 1.3) * choppy, y, w, 2);
        }
        for (const f of flies) { glow(g, f.x, f.y, 7, '#E9FF9A', 0.6 + Math.sin(t * 4 + f.ph) * 0.3); g.fillStyle = '#F6FFC9'; g.beginPath(); g.arc(f.x, f.y, 1.4, 0, TAU); g.fill(); }
      },
    };
  },
};

// ---- Washed clean: each count washes a stain away; at the end the slate shines ----
SCENES.forgive = {
  name: 'Washed clean', make() {
    const rand = seeded(5), N = 20;
    const stains = [...Array(N)].map(() => ({ x: 60 + rand() * 180, y: 52 + rand() * 140, rx: 7 + rand() * 10, ry: 5 + rand() * 7, rot: rand() * 3, a: 1, fade: 0 }));
    let cleaned = 0, doneAt = -9, now = 0, B = 0;
    return {
      init(info) { cleaned = litCount(info.f, N); stains.forEach((s, i) => { s.a = i < cleaned ? 0 : 1; s.fade = 0; }); B = info.f; doneAt = -9; },
      tap(info, fx) {
        const n = litCount(info.f, N);
        if (n < cleaned) { this.init(info); return; }
        for (let i = cleaned; i < n; i += 1) {
          const s = stains[i]; s.fade = 1;
          fx.burst(s.x, s.y - 30, { n: 12, color: ['#7FD3F7', '#BDEBFF'], speed: 120, size: 2, gravity: 300, life: 0.6, dir: Math.PI / 2, spread: 1 });
          fx.burst(s.x, s.y, { n: 6, shape: 'bubble', color: '#FFFFFF', speed: 30, size: 3, gravity: -40, life: 0.9 });
        }
        cleaned = Math.max(cleaned, n);
        if (info.done) { doneAt = now; fx.burst(150, 120, { n: 18, shape: 'star', color: ['#FFFFFF', '#CFF3FF'], speed: 90, gravity: 0, life: 1.1 }); }
      },
      update(dt, t) { now = t; for (const s of stains) if (s.fade) { s.a = Math.max(0, s.a - dt * 1.8); if (!s.a) s.fade = 0; } B += (cleaned / N - B) * Math.min(1, dt * 2); },
      draw(g, t) {
        sky(g, '#DCEFF8', '#BFDCEB');
        g.fillStyle = 'rgba(0,0,0,0.1)'; rrect(g, 44, 34, 216, 180, 18); g.fill();
        const cg = g.createLinearGradient(40, 30, 260, 210); cg.addColorStop(0, `rgb(${Math.round(lerp(214, 255, B))},${Math.round(lerp(206, 255, B))},${Math.round(lerp(190, 255, B))})`); cg.addColorStop(1, `rgb(${Math.round(lerp(196, 240, B))},${Math.round(lerp(188, 249, B))},${Math.round(lerp(172, 255, B))})`);
        g.fillStyle = cg; rrect(g, 40, 30, 216, 180, 18); g.fill();
        for (const s of stains) {
          if (s.a <= 0) continue;
          g.globalAlpha = s.a; g.fillStyle = '#5C5048'; g.beginPath(); g.ellipse(s.x, s.y, s.rx, s.ry, s.rot, 0, TAU); g.fill();
          g.beginPath(); g.arc(s.x + s.rx * 0.9, s.y + 2, s.ry * 0.4, 0, TAU); g.fill(); g.globalAlpha = 1;
        }
        g.save(); rrect(g, 40, 30, 216, 180, 18); g.clip(); shine(g, t, doneAt); g.restore();
      },
    };
  },
};

// ---- Mended in gold: each count fills one crack of a broken tile with gold ----
SCENES.mend = {
  name: 'Mended in gold', make() {
    const rand = seeded(3), cx = 150, cy = 122, N = 16;
    const star = [...Array(16)].map((_, k) => { const a = (k * Math.PI) / 8 - Math.PI / 2, r = k % 2 ? 62 : 86; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
    const cracks = [...Array(N)].map((_, i) => {
      const a = (i / N) * TAU + 0.2, len = 52 + rand() * 22; let x = cx + 12 * Math.cos(a), y = cy + 12 * Math.sin(a); const pts = [[x, y]];
      for (let s = 1; s <= 4; s += 1) { const aa = a + (rand() - 0.5) * 0.7; x += (len / 4) * Math.cos(aa); y += (len / 4) * Math.sin(aa); pts.push([x, y]); }
      return pts;
    });
    let done = 0, flows = [], doneAt = -9, now = 0;
    const along = (pts, q) => { const segs = pts.length - 1, p = q * segs, i = Math.min(segs - 1, Math.floor(p)), k = p - i; return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k), i, k]; };
    return {
      init(info) { done = litCount(info.f, N); flows = []; doneAt = -9; },
      tap(info, fx) {
        const n = litCount(info.f, N);
        if (n < done) { done = n; flows = []; }
        for (let i = done; i < n; i += 1) flows.push({ i, t: 0 });
        done = Math.max(done, n); this.fx = fx;
        if (info.done) { doneAt = now + 0.5; }
      },
      update(dt, t) {
        now = t;
        for (const f of flows) {
          f.t += dt / 0.55;
          if (R() < 0.6) { const [x, y] = along(cracks[f.i], clamp(f.t)); this.fx?.burst(x, y, { n: 1, shape: 'spark', color: '#FFE38A', speed: 40, size: 1.3, gravity: 0, life: 0.3 }); }
        }
        flows = flows.filter((f) => f.t < 1);
      },
      draw(g, t) {
        sky(g, '#F4F1EC', '#E2DACC');
        g.fillStyle = 'rgba(0,0,0,0.12)'; poly(g, star.map(([x, y]) => [x + 3, y + 5])); g.fill();
        const tg = g.createLinearGradient(60, 40, 240, 210); tg.addColorStop(0, '#3A8A84'); tg.addColorStop(1, '#245E59'); g.fillStyle = tg; poly(g, star); g.fill();
        g.strokeStyle = '#1D4A46'; g.lineWidth = 3; poly(g, star); g.stroke();
        g.strokeStyle = 'rgba(160,215,207,0.5)'; g.lineWidth = 1; poly(g, star.map(([x, y]) => [cx + (x - cx) * 0.75, cy + (y - cy) * 0.75])); g.stroke();
        g.fillStyle = '#EDE3CC'; g.beginPath(); g.arc(cx, cy, 15, 0, TAU); g.fill();
        cracks.forEach((pts, i) => {
          const fl = flows.find((f) => f.i === i);
          g.lineCap = 'round'; g.lineJoin = 'round';
          g.strokeStyle = '#122C2A'; g.lineWidth = 2.2; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
          if (i >= done) return;
          const q = fl ? easeOut(fl.t) : 1;
          const [ex, ey, si, sk] = along(pts, q);
          const path = () => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k <= si; k += 1) g.lineTo(pts[k][0], pts[k][1]); g.lineTo(ex, ey); };
          g.strokeStyle = 'rgba(255,215,106,0.35)'; g.lineWidth = 7; path(); g.stroke();
          g.strokeStyle = '#E8B949'; g.lineWidth = 3.2; path(); g.stroke();
          g.strokeStyle = '#FFF1B8'; g.lineWidth = 1; path(); g.stroke();
          void sk;
        });
        g.save(); poly(g, star); g.clip(); shine(g, t, doneAt); g.restore();
      },
    };
  },
};

// ---- The balance: each count drops a pearl into the pan, and the beam tips ----
SCENES.scale = {
  name: 'The balance', make() {
    const N = 15;
    const slot = (i) => { const row = i < 5 ? 0 : i < 9 ? 1 : i < 12 ? 2 : i < 14 ? 3 : 4, k = [0, 5, 9, 12, 14][row], w = [5, 4, 3, 2, 1][row]; return [-(w - 1) * 6 + (i - k) * 12, -6 - row * 10]; };
    let n = 0, ang = 0, av = 0, drops = [];
    return {
      init(info) { n = litCount(info.f, N); ang = (n / N) * 0.16; av = 0; drops = []; },
      tap(info, fx) {
        const m = litCount(info.f, N);
        if (m < n) { n = m; drops = []; }
        for (let i = n; i < m; i += 1) drops.push({ i, y: -10, vy: 0 });
        n = Math.max(n, m); this.fx = fx;
        if (info.extra) fx.burst(210, 120, { n: 6, shape: 'star', color: '#FFE38A', speed: 50, gravity: 0, life: 0.7 });
      },
      update(dt) {
        const settled = n - drops.length;
        av += ((settled / N) * 0.16 - ang) * 40 * dt - av * 3 * dt; ang += av * dt;
        for (const d of drops) {
          d.vy += 700 * dt; d.y += d.vy * dt;
          const py = 128 + Math.sin(ang) * 60 + slot(d.i)[1];
          if (d.y >= py) { d.done = true; av += 0.25; this.fx?.burst(210 + slot(d.i)[0], py, { n: 5, shape: 'spark', color: '#FFFFFF', speed: 40, size: 1.2, gravity: 0, life: 0.3 }); }
        }
        drops = drops.filter((d) => !d.done);
      },
      draw(g) {
        sky(g, '#FBF3FF', '#E7DAF3');
        g.fillStyle = '#7E61A6'; rrect(g, 146, 44, 8, 158, 3); g.fill(); poly(g, [[110, 214], [190, 214], [176, 200], [124, 200]]); g.fill();
        g.save(); g.translate(150, 46); g.rotate(ang);
        g.fillStyle = '#C9A443'; rrect(g, -86, -3, 172, 6, 3); g.fill();
        g.restore();
        g.fillStyle = '#E0BE5C'; g.beginPath(); g.arc(150, 46, 7, 0, TAU); g.fill();
        const pan = (dx, side) => {
          const px = 150 + Math.cos(ang) * dx, py = 46 + Math.sin(ang) * dx;
          const by = py + 82;
          g.strokeStyle = '#B59A5A'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(px, py); g.lineTo(px - 22, by); g.moveTo(px, py); g.lineTo(px + 22, by); g.stroke();
          g.fillStyle = '#C9A443'; g.beginPath(); g.moveTo(px - 26, by); g.lineTo(px + 26, by); g.quadraticCurveTo(px + 22, by + 14, px, by + 14); g.quadraticCurveTo(px - 22, by + 14, px - 26, by); g.fill();
          if (side > 0) {
            const settled = n - drops.length;
            for (let i = 0; i < n; i += 1) {
              const d = drops.find((q) => q.i === i); if (d) continue;
              const [sx, sy] = slot(i); const pg = g.createRadialGradient(px + sx - 2, by + sy - 2, 1, px + sx, by + sy, 6);
              pg.addColorStop(0, '#FFFFFF'); pg.addColorStop(1, '#D8CCB8'); g.fillStyle = pg; g.beginPath(); g.arc(px + sx, by + sy, 5.6, 0, TAU); g.fill();
            }
            void settled;
            for (const d of drops) { const [sx] = slot(d.i); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(px + sx, d.y, 5.6, 0, TAU); g.fill(); }
          }
        };
        pan(-78, -1); pan(78, 1);
      },
    };
  },
};

// ---- Treasure: each count drops a gem or coin into the chest ----
SCENES.treasure = {
  name: 'Treasure', make() {
    const N = 24, rand = seeded(11);
    const COLORS = ['#3FB6A8', '#E2557B', '#F5C04A', '#6C8CF0', '#9BE07A', '#F5C04A'];
    const slots = [...Array(N)].map((_, i) => ({ x: 104 + rand() * 92, y: 150 - (i / N) * 34 - rand() * 6, c: COLORS[i % COLORS.length], s: 6 + rand() * 3, coin: i % 3 === 2 }));
    let n = 0, drops = [], doneAt = -9, now = 0;
    const gem = (g, x, y, s, c, coin, rot = 0) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      if (coin) { g.fillStyle = '#E8B54A'; g.beginPath(); g.ellipse(0, 0, s, s * 0.9, 0, 0, TAU); g.fill(); g.strokeStyle = '#FFE59A'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(0, 0, s * 0.6, s * 0.55, 0, 0, TAU); g.stroke(); }
      else { g.fillStyle = c; poly(g, [[0, -s], [s, -s * 0.2], [s * 0.5, s], [-s * 0.5, s], [-s, -s * 0.2]]); g.fill(); g.fillStyle = 'rgba(255,255,255,0.45)'; poly(g, [[0, -s], [s * 0.4, -s * 0.2], [-s * 0.4, -s * 0.2]]); g.fill(); }
      g.restore();
    };
    return {
      init(info) { n = litCount(info.f, N); drops = []; doneAt = info.done ? -9 : -9; },
      tap(info, fx) {
        const m = litCount(info.f, N);
        if (m < n) { n = m; drops = []; }
        for (let i = n; i < m; i += 1) drops.push({ i, t: 0 });
        n = Math.max(n, m); this.fx = fx;
        if (info.done) doneAt = now + 0.5;
      },
      update(dt, t) {
        now = t;
        for (const d of drops) { d.t += dt / 0.6; if (d.t >= 1 && !d.hit) { d.hit = true; const s = slots[d.i]; this.fx?.burst(s.x, s.y, { n: 7, shape: 'star', color: ['#FFF3B0', '#FFFFFF'], speed: 60, size: 1.6, gravity: 30, life: 0.6 }); } }
        drops = drops.filter((d) => d.t < 1);
      },
      draw(g, t) {
        sky(g, '#FFF7E0', '#F1DCAE');
        const shineK = clamp((now - doneAt) / 1);
        if (doneAt > 0 && now > doneAt) {
          g.save(); g.translate(150, 130); g.rotate(t * 0.2);
          for (let i = 0; i < 12; i += 1) { g.rotate(TAU / 12); g.fillStyle = `rgba(255,220,120,${0.3 * shineK})`; poly(g, [[0, -6], [170, -22], [170, 22], [0, 6]]); g.fill(); }
          g.restore();
        }
        g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.ellipse(150, 214, 86, 9, 0, 0, TAU); g.fill();
        // Lid, open.
        g.fillStyle = '#7A4521'; poly(g, [[86, 128], [214, 128], [204, 78], [96, 78]]); g.fill();
        g.fillStyle = '#E8B54A'; g.fillRect(104, 78, 6, 50); g.fillRect(190, 78, 6, 50);
        g.fillStyle = '#4A2A12'; g.fillRect(90, 126, 120, 10);
        for (let i = 0; i < n; i += 1) { if (drops.some((d) => d.i === i)) continue; const s = slots[i]; gem(g, s.x, s.y, s.s, s.c, s.coin); }
        g.fillStyle = '#9A5B2E'; rrect(g, 84, 140, 132, 72, 6); g.fill();
        g.fillStyle = '#86491F'; g.fillRect(84, 140, 132, 12);
        g.fillStyle = '#E8B54A'; g.fillRect(100, 140, 7, 72); g.fillRect(193, 140, 7, 72); rrect(g, 140, 150, 20, 20, 3); g.fill();
        for (const d of drops) { const s = slots[d.i]; const k = d.t; gem(g, s.x, lerp(-10, s.y, k * k), s.s, s.c, s.coin, k * 6); }
      },
    };
  },
};

// ---- Fortress: each count sets a brick in the wall; at the end a shield rises over it ----
SCENES.shield = {
  name: 'Fortress', make() {
    const N = 24;
    const brick = (i) => { const row = Math.floor(i / 6), col = i % 6; return [46 + col * 35 + (row % 2 ? 17 : 0) - (row % 2 && col === 5 ? 35 * 6 : 0), 196 - (row + 1) * 22]; };
    let n = 0, drops = [], S = 0, now = 0;
    return {
      init(info) { n = litCount(info.f, N); drops = []; S = info.done ? 1 : 0; },
      tap(info, fx) {
        const m = litCount(info.f, N);
        if (m < n) { n = m; drops = []; S = 0; }
        for (let i = n; i < m; i += 1) drops.push({ i, t: 0 });
        n = Math.max(n, m); this.fx = fx;
        if (info.done) this.rise = true;
      },
      update(dt, t) {
        now = t;
        for (const d of drops) {
          d.t += dt / 0.5;
          if (d.t >= 0.36 && !d.hit) { d.hit = true; const [x, y] = brick(d.i); this.fx?.burst(x + 16, y + 20, { n: 8, color: '#D9CDB8', speed: 40, size: 2.4, gravity: 20, life: 0.6, dir: -Math.PI / 2, spread: 2.6 }); if (this.fx) this.fx.shake = 2; }
        }
        drops = drops.filter((d) => d.t < 1);
        if (this.rise) S = Math.min(1, S + dt / 1.2);
      },
      draw(g, t) {
        sky(g, '#E8F0FA', '#CFDCEC');
        g.fillStyle = '#B7C4A8'; g.fillRect(0, 196, W, 54);
        if (S > 0) {
          const y = lerp(120, 16, easeOutBack(S));
          glow(g, 150, y + 40, 80, '#FFFFFF', 0.8 * S);
          g.fillStyle = '#4C7DC9'; g.strokeStyle = '#2D5698'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(150, y); g.lineTo(186, y + 13); g.lineTo(186, y + 36); g.quadraticCurveTo(186, y + 60, 150, y + 72); g.quadraticCurveTo(114, y + 60, 114, y + 36); g.lineTo(114, y + 13); g.closePath(); g.fill(); g.stroke();
          g.strokeStyle = '#FFFFFF'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(136, y + 36); g.lineTo(146, y + 46); g.lineTo(166, y + 26); g.stroke();
        }
        for (let i = 0; i < n; i += 1) {
          const d = drops.find((q) => q.i === i); const [x, y] = brick(i);
          const yy = d ? lerp(-30, y, easeOutBounce(d.t)) : y;
          const bg = g.createLinearGradient(0, yy, 0, yy + 20); bg.addColorStop(0, '#9FB2CA'); bg.addColorStop(1, '#7E93AE');
          g.fillStyle = bg; rrect(g, x, yy, 33, 20, 3); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 3, yy + 3, 27, 3);
        }
        void now;
      },
    };
  },
};

// ---- Harvest: each count raises a stalk of wheat that sways in the wind ----
SCENES.provision = {
  name: 'Harvest', make() {
    const N = 16;
    const stalks = [...Array(N)].map((_, i) => ({ x: 24 + i * 16.8 + (i % 2) * 4, h: 70 + ((i * 37) % 34), ph: i * 0.5 }));
    let n = 0, grow = [], birds = [], done = false;
    return {
      init(info) { n = litCount(info.f, N); grow = []; done = info.done; },
      tap(info, fx) {
        const m = litCount(info.f, N);
        if (m < n) { n = m; grow = []; }
        for (let i = n; i < m; i += 1) { grow.push({ i, t: 0 }); fx.burst(stalks[i].x, 196 - stalks[i].h, { n: 6, color: '#F2C45A', speed: 50, size: 1.6, gravity: 120, life: 0.6 }); }
        n = Math.max(n, m);
        if (info.done && !done) { done = true; birds = [...Array(4)].map((_, k) => ({ x: -20 - k * 30, y: 50 + k * 12, ph: k })); }
      },
      update(dt) { for (const q of grow) q.t += dt / 0.7; grow = grow.filter((q) => q.t < 1); for (const b of birds) { b.x += 40 * dt; b.ph += dt * 8; } birds = birds.filter((b) => b.x < W + 30); },
      draw(g, t) {
        sky(g, '#FFF2CF', '#FBE3A6');
        glow(g, 236, 52, 50 + n * 2, '#FFE07A', 0.9);
        g.fillStyle = '#FFD45E'; g.beginPath(); g.arc(236, 52, 20, 0, TAU); g.fill();
        g.fillStyle = '#D8B26E'; g.beginPath(); g.moveTo(0, 200); g.quadraticCurveTo(150, 186, W, 200); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        g.fillStyle = '#B98A4E'; g.beginPath(); g.moveTo(0, 220); g.quadraticCurveTo(150, 206, W, 220); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        for (let i = 0; i < n; i += 1) {
          const s = stalks[i]; const q = grow.find((x) => x.i === i); const k = q ? easeOutBack(q.t) : 1;
          const h = s.h * k, bend = Math.sin(t * 1.3 + s.ph) * 5;
          const bx = s.x, by = 206, tx = bx + bend, ty = by - h;
          g.strokeStyle = '#C9922E'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx, by - h * 0.5, tx, ty); g.stroke();
          g.fillStyle = '#E3AA3C';
          for (let j = 0; j < 6; j += 1) {
            const yy = ty + 4 + j * 5.5, xx = tx + (j % 2 ? 3.5 : -3.5);
            g.save(); g.translate(xx, yy); g.rotate(j % 2 ? 0.5 : -0.5); g.beginPath(); g.ellipse(0, 0, 2.8, 5, 0, 0, TAU); g.fill(); g.restore();
          }
          g.strokeStyle = '#E3AA3C'; g.lineWidth = 1; g.beginPath(); g.moveTo(tx, ty + 2); g.lineTo(tx + bend * 0.3, ty - 10); g.stroke();
        }
        g.strokeStyle = '#5B4A3A'; g.lineWidth = 1.6;
        for (const b of birds) { const w = Math.sin(b.ph) * 5; g.beginPath(); g.moveTo(b.x - 7, b.y - w); g.quadraticCurveTo(b.x - 3, b.y - 2, b.x, b.y); g.quadraticCurveTo(b.x + 3, b.y - 2, b.x + 7, b.y - w); g.stroke(); }
      },
    };
  },
};

// ---- Star pattern: an eight-pointed rosette of Islamic geometry, drawn line by line in gold ----
SCENES.pattern = {
  name: 'Star pattern', make() {
    const cx = 150, cy = 125;
    const at = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    const segs = [];
    const oct = (k) => (k * TAU) / 8 - Math.PI / 2;
    for (let k = 0; k < 8; k += 1) segs.push([at(oct(k), 34), at(oct(k + 1), 34)]); // the inner octagon
    for (let k = 0; k < 8; k += 1) segs.push([at(oct(k), 92), at(oct(k + 3), 92)]); // the eight-pointed star {8/3}
    for (let k = 0; k < 16; k += 1) { const a = (k * TAU) / 16 - Math.PI / 2; segs.push([at(a, k % 2 ? 72 : 106), at(a + TAU / 16, k % 2 ? 106 : 72)]); } // the outer crown
    const N = segs.length;
    const rand = seeded(77);
    const dust = [...Array(40)].map(() => ({ x: rand() * W, y: rand() * H, r: 0.5 + rand(), ph: rand() * TAU }));
    let lit = 0, drawing = [], doneAt = -9, now = 0;
    return {
      init(info) { lit = litCount(info.f, N); drawing = []; doneAt = info.done ? -9 : -9; },
      tap(info, fx) {
        const n = info.done ? N : litCount(info.f, N);
        if (n < lit) { lit = 0; drawing = []; }
        for (let i = lit; i < n; i += 1) { drawing.push({ i, t0: now + (i - lit) * 0.06 }); const [, [x, y]] = segs[i]; fx.burst(x, y, { n: 7, shape: 'spark', color: ['#FFE6A0', '#FFFFFF'], speed: 55, size: 1.5, gravity: 0, life: 0.5 }); }
        lit = Math.max(lit, n);
        if (info.done) { doneAt = now; fx.ring(cx, cy, { r: 140, color: '#FFE6A0', life: 1.2, w: 3 }); fx.burst(cx, cy, { n: 26, shape: 'star', color: ['#FFE6A0', '#FFFFFF', '#9EE6D8'], speed: 120, gravity: 0, life: 1.2 }); }
      },
      update(dt, t) { now = t; drawing = drawing.filter((d) => t - d.t0 < 0.45); },
      draw(g, t) {
        const bg = g.createRadialGradient(cx, cy, 10, cx, cy, 200); bg.addColorStop(0, '#0F4C4A'); bg.addColorStop(1, '#06222E');
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const d of dust) { g.fillStyle = `rgba(160,235,220,${0.12 + Math.sin(t * 1.5 + d.ph) * 0.1})`; g.beginPath(); g.arc(d.x, d.y, d.r, 0, TAU); g.fill(); }
        const spin = Math.sin(t * 0.15) * 0.03 + (t - doneAt < 30 ? (t - doneAt) * 0.02 : 0);
        g.save(); g.translate(cx, cy); g.rotate(spin); g.translate(-cx, -cy);
        g.strokeStyle = 'rgba(158,230,216,0.13)'; g.lineWidth = 1; g.lineCap = 'round';
        for (const [[x1, y1], [x2, y2]] of segs) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } // the faint guide
        const full = clamp(1 - (t - doneAt) / 2.5);
        glow(g, cx, cy, 60 + lit * 2.4, '#FFD27A', 0.12 + (lit / N) * 0.2 + full * 0.3);
        for (let i = 0; i < lit; i += 1) {
          const d = drawing.find((x) => x.i === i);
          const k = d ? easeOut((t - d.t0) / 0.4) : 1;
          if (k <= 0) continue;
          const [[x1, y1], [x2, y2]] = segs[i], x = lerp(x1, x2, k), y = lerp(y1, y2, k);
          g.strokeStyle = 'rgba(255,210,122,0.35)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x, y); g.stroke();
          const lg = g.createLinearGradient(x1, y1, x2, y2); lg.addColorStop(0, '#FFF1C4'); lg.addColorStop(1, '#E9B44C');
          g.strokeStyle = lg; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x, y); g.stroke();
          if (d && k < 1) glow(g, x, y, 10, '#FFFFFF', 0.8);
        }
        g.fillStyle = lit ? '#FFE6A0' : 'rgba(255,230,160,0.3)'; star4(g, cx, cy, 5 + Math.sin(t * 2) * 0.8 + full * 4);
        g.restore();
        shine(g, t, doneAt);
      },
    };
  },
};

// ---- Northern lights: curtains of light over the mountains grow brighter with each count ----
SCENES.aurora = {
  name: 'Northern lights', make() {
    const rand = seeded(91);
    const stars = [...Array(80)].map(() => ({ x: rand() * W, y: rand() * 150, r: 0.3 + rand() * 0.9, ph: rand() * TAU }));
    let f = 0, show = 0, pulses = [], now = 0, doneAt = -9;
    const ribbons = [
      { y: 70, amp: 18, k: 0.022, sp: 0.35, c1: '#5BF2B4', c2: '#3BB3FF', h: 70 },
      { y: 92, amp: 14, k: 0.03, sp: -0.5, c1: '#8CFFC8', c2: '#B17CFF', h: 55 },
      { y: 58, amp: 22, k: 0.017, sp: 0.25, c1: '#3EE6C4', c2: '#FF7CCB', h: 50 },
    ];
    const ridge = (g, base, amp, seed, color) => {
      const r = seeded(seed); g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) g.lineTo(x, base - amp * (0.3 + r()) - (x % 60 === 0 ? amp * 0.6 : 0));
      g.lineTo(W, H); g.closePath(); g.fill();
    };
    return {
      init(info) { f = info.f; show = f; pulses = []; },
      tap(info, fx, at) {
        f = info.done ? 1 : info.f;
        pulses.push({ x: at ? at.x : 60 + R() * 180, t0: now });
        fx.burst(at ? at.x : 150, at ? at.y : 80, { n: 6, shape: 'star', color: ['#C8FFE8', '#FFFFFF'], speed: 40, gravity: 0, life: 0.8 });
        if (info.done) { doneAt = now; fx.burst(150, 70, { n: 30, shape: 'star', color: ['#8CFFC8', '#FFFFFF', '#FF9BD8'], speed: 110, gravity: 0, life: 1.4 }); }
      },
      update(dt, t) { now = t; show += (f - show) * Math.min(1, dt * 3); pulses = pulses.filter((p) => t - p.t0 < 2); },
      draw(g, t) {
        sky(g, '#030A1E', '#0D2A44');
        for (const s of stars) { g.fillStyle = `rgba(255,255,255,${0.3 + Math.sin(t * 1.8 + s.ph) * 0.25})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); }
        g.save(); g.globalCompositeOperation = 'lighter';
        const glowAll = 0.18 + show * 0.82 + clamp(1 - (t - doneAt) / 3) * 0.4;
        ribbons.forEach((rb, ri) => {
          if (show < ri * 0.25) return;
          const a = clamp((show - ri * 0.25) * 2) * glowAll;
          for (let x = -6; x <= W + 6; x += 4) {
            let boost = 0;
            for (const p of pulses) { const d = Math.abs(x - p.x) - (t - p.t0) * 140; boost += Math.exp(-(d * d) / 900) * clamp(1 - (t - p.t0) / 2); }
            const y = rb.y + Math.sin(x * rb.k + t * rb.sp + ri) * rb.amp + Math.sin(x * rb.k * 2.3 - t * 0.7) * rb.amp * 0.3;
            const h = rb.h * (0.7 + 0.3 * Math.sin(x * 0.05 + t + ri));
            const gr = g.createLinearGradient(0, y - h, 0, y + 8);
            gr.addColorStop(0, rgba(rb.c2, 0)); gr.addColorStop(0.6, rgba(rb.c2, 0.18 * a * (1 + boost))); gr.addColorStop(0.92, rgba(rb.c1, 0.55 * a * (1 + boost))); gr.addColorStop(1, rgba(rb.c1, 0));
            g.fillStyle = gr; g.fillRect(x, y - h, 4.5, h + 8);
          }
        });
        g.restore();
        ridge(g, 175, 40, 5, '#0B1B2E');
        // Snow caps on the far range.
        ridge(g, 200, 26, 9, '#081423');
        const lake = g.createLinearGradient(0, 205, 0, H); lake.addColorStop(0, '#0E2A3C'); lake.addColorStop(1, '#06121F');
        g.fillStyle = lake; g.fillRect(0, 205, W, H - 205);
        g.globalAlpha = 0.25 * glowAll; g.fillStyle = '#5BF2B4';
        for (let i = 0; i < 6; i += 1) { const y = 210 + i * 6; g.fillRect(30 + Math.sin(t + i) * 10, y, 240 - i * 20, 1); }
        g.globalAlpha = 1;
      },
    };
  },
};

// ---- Fireflies: each count lets a firefly rise from the grass; at the end they gather in a circle of light ----
SCENES.fireflies = {
  name: 'Fireflies', make() {
    const rand = seeded(55), N = 33;
    const blades = [...Array(70)].map(() => ({ x: rand() * W, h: 18 + rand() * 34, ph: rand() * TAU, c: rand() > 0.5 ? '#0E2A22' : '#12362A' }));
    let flies = [], now = 0, gather = 0, doneAt = -9;
    const spawn = (x, y, instant) => ({ x, y, vx: (R() - 0.5) * 10, vy: instant ? 0 : -26, ph: R() * TAU, hx: 30 + R() * 240, hy: 40 + R() * 120, born: instant ? -9 : now });
    return {
      init(info) {
        const n = info.done ? N : litCount(info.f, N);
        flies = [...Array(n)].map(() => { const fl = spawn(30 + R() * 240, 40 + R() * 120, true); fl.x = fl.hx; fl.y = fl.hy; return fl; });
        gather = info.done ? 1 : 0;
      },
      tap(info, fx, at) {
        const n = info.done ? N : litCount(info.f, N);
        if (n < flies.length) flies = [];
        while (flies.length < n) { const x = at ? at.x : 40 + R() * 220; flies.push(spawn(x, 215, false)); fx.burst(x, 214, { n: 5, shape: 'spark', color: '#E8FF9A', speed: 40, size: 1.3, gravity: -10, life: 0.5 }); }
        if (info.done) { doneAt = now; gather = 1; }
      },
      update(dt, t) {
        now = t;
        flies.forEach((fl, i) => {
          const a = (i / Math.max(1, flies.length)) * TAU + t * 0.3;
          const tx = gather ? 150 + Math.cos(a) * 62 : fl.hx + Math.sin(t * 0.5 + fl.ph) * 22;
          const ty = gather ? 110 + Math.sin(a) * 48 : fl.hy + Math.cos(t * 0.7 + fl.ph) * 14;
          fl.vx += ((tx - fl.x) * 1.2 - fl.vx * 1.4) * dt; fl.vy += ((ty - fl.y) * 1.2 - fl.vy * 1.4) * dt;
          fl.x += fl.vx * dt; fl.y += fl.vy * dt;
        });
      },
      draw(g, t) {
        sky(g, '#0B1D3A', '#1F4A4A');
        glow(g, 236, 46, 60, '#F6E7B0', 0.18); g.fillStyle = '#F8EDC6'; g.beginPath(); g.arc(236, 46, 13, 0, TAU); g.fill();
        g.fillStyle = '#123028'; g.beginPath(); g.moveTo(0, 210); g.quadraticCurveTo(80, 190, 160, 206); g.quadraticCurveTo(240, 220, W, 200); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        g.save(); g.globalCompositeOperation = 'lighter';
        if (gather) glow(g, 150, 110, 90, '#E8FF9A', 0.12 + 0.08 * Math.sin(t * 2) + clamp(1 - (t - doneAt) / 2) * 0.3);
        for (const fl of flies) {
          const b = 0.55 + 0.45 * Math.sin(t * 3.2 + fl.ph);
          glow(g, fl.x, fl.y, 14 * b + 4, '#D9FF7A', 0.5 * b);
          g.fillStyle = `rgba(250,255,210,${0.6 + b * 0.4})`; g.beginPath(); g.arc(fl.x, fl.y, 1.6, 0, TAU); g.fill();
        }
        g.restore();
        for (const bl of blades) {
          const sw = Math.sin(t * 1.3 + bl.ph) * 4;
          g.strokeStyle = bl.c; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(bl.x, H); g.quadraticCurveTo(bl.x + sw * 0.4, H - bl.h * 0.6, bl.x + sw, H - bl.h); g.stroke();
        }
      },
    };
  },
};

// ---- Garden in bloom: each count opens a flower on the hill; petals drift in the breeze ----
SCENES.bloom = {
  name: 'Garden in bloom', make() {
    const rand = seeded(12), N = 21;
    const COLS = [['#FF8FB1', '#FFD6E2'], ['#FFB86B', '#FFE7C2'], ['#C79BFF', '#EEDDFF'], ['#FF6F7D', '#FFD0D4'], ['#FFE36E', '#FFF6C9']];
    const spots = [...Array(N)].map((_, i) => {
      const x = 22 + ((i * 97) % 256) + (rand() - 0.5) * 10, base = 205 - Math.sin((x / W) * Math.PI) * 26;
      return { x, base, h: 32 + rand() * 50, s: 9 + rand() * 6, c: COLS[i % COLS.length], ph: rand() * TAU, petals: 5 + (i % 3) };
    }); // in the order they open: spread along the hill
    let open = [], drift = [], now = 0, doneAt = -9;
    return {
      init(info) { const n = info.done ? N : litCount(info.f, N); open = [...Array(n)].map((_, i) => ({ i, t0: -9 })); drift = []; },
      tap(info, fx) {
        const n = info.done ? N : litCount(info.f, N);
        if (n < open.length) open = [];
        for (let i = open.length; i < n; i += 1) {
          open.push({ i, t0: now }); const s = spots[i];
          fx.burst(s.x, s.base - s.h, { n: 8, shape: 'petal', color: s.c, speed: 60, size: 2.2, gravity: 30, life: 0.9 });
        }
        if (info.done) { doneAt = now; for (let k = 0; k < 30; k += 1) drift.push({ x: R() * W, y: -10 - R() * 80, c: COLS[k % 5][0], ph: R() * TAU, r: R() * TAU }); }
      },
      update(dt, t) {
        now = t;
        if (open.length && R() < dt * (0.6 + open.length * 0.08)) drift.push({ x: -10, y: 30 + R() * 150, c: COLS[Math.floor(R() * 5)][0], ph: R() * TAU, r: R() * TAU, side: true });
        for (const d of drift) { d.x += (d.side ? 34 : 12) * dt + Math.sin(t * 2 + d.ph) * 0.3; d.y += (d.side ? 6 : 30) * dt; d.r += dt * 2; }
        drift = drift.filter((d) => d.x < W + 20 && d.y < H + 10);
      },
      draw(g, t) {
        sky(g, '#FFE3EC', '#FFF6E6');
        glow(g, 60, 50, 90, '#FFFFFF', 0.6);
        cloud(g, 220 + Math.sin(t * 0.1) * 10, 42, 0.9, 'rgba(255,255,255,0.8)');
        const hill = g.createLinearGradient(0, 170, 0, H); hill.addColorStop(0, '#9ED98C'); hill.addColorStop(1, '#5DAA6A');
        g.fillStyle = hill; g.beginPath(); g.moveTo(0, 212); g.quadraticCurveTo(150, 160, W, 212); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        for (const o of [...open].sort((a, b) => spots[a.i].base - spots[b.i].base)) { // the far ones first
          const s = spots[o.i], k = o.t0 < 0 ? 1 : easeOutBack((now - o.t0) / 0.7), sway = Math.sin(t * 1.4 + s.ph) * 2.5;
          const tx = s.x + sway, ty = s.base - s.h * clamp(k * 1.4);
          g.strokeStyle = '#3E8A4E'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(s.x, s.base); g.quadraticCurveTo(s.x + sway * 0.3, s.base - s.h * 0.5, tx, ty); g.stroke();
          g.fillStyle = '#4FA35E'; g.beginPath(); g.ellipse(s.x + 4, s.base - s.h * 0.35, 5, 2.2, -0.5, 0, TAU); g.fill();
          const r = s.s * clamp(k);
          for (let p = 0; p < s.petals; p += 1) {
            const a = (p / s.petals) * TAU + t * 0.2;
            g.fillStyle = s.c[0]; g.beginPath(); g.ellipse(tx + Math.cos(a) * r * 0.6, ty + Math.sin(a) * r * 0.6, r * 0.62, r * 0.36, a, 0, TAU); g.fill();
          }
          g.fillStyle = s.c[1]; g.beginPath(); g.arc(tx, ty, r * 0.3, 0, TAU); g.fill();
          g.fillStyle = '#FFC93C'; g.beginPath(); g.arc(tx, ty, r * 0.16, 0, TAU); g.fill();
        }
        for (const d of drift) { g.save(); g.translate(d.x, d.y); g.rotate(d.r); g.fillStyle = rgba(d.c, 0.85); g.beginPath(); g.ellipse(0, 0, 3.2, 1.8, 0, 0, TAU); g.fill(); g.restore(); }
        shine(g, t, doneAt);
      },
    };
  },
};

// ---- Moonrise at sea: the moon rises with the count; each count sends a ripple of light across the water ----
SCENES.moonsea = {
  name: 'Moonrise at sea', make() {
    const rand = seeded(64);
    const stars = [...Array(60)].map(() => ({ x: rand() * W, y: rand() * 120, r: 0.3 + rand() * 0.8, ph: rand() * TAU }));
    let f = 0, shown = 0, ripples = [], now = 0, doneAt = -9;
    const HZ = 150;
    return {
      init(info) { f = info.done ? 1 : info.f; shown = f; ripples = []; },
      tap(info, fx, at) {
        f = info.done ? 1 : info.f;
        const x = at && at.y > HZ ? at.x : 150 + (R() - 0.5) * 80, y = at && at.y > HZ ? at.y : 190 + R() * 30;
        ripples.push({ x, y, t0: now });
        fx.burst(x, y, { n: 6, shape: 'spark', color: ['#FFF4D0', '#FFFFFF'], speed: 40, size: 1.2, gravity: 20, life: 0.5 });
        if (info.done) { doneAt = now; fx.burst(150, 60, { n: 24, shape: 'star', color: ['#FFF4D0', '#FFFFFF'], speed: 100, gravity: 0, life: 1.3 }); }
      },
      update(dt, t) { now = t; shown += (f - shown) * Math.min(1, dt * 2.5); ripples = ripples.filter((r) => t - r.t0 < 2.4); },
      draw(g, t) {
        const night = shown;
        const sg = g.createLinearGradient(0, 0, 0, HZ);
        sg.addColorStop(0, night > 0.5 ? '#0A1433' : '#1E2A5A'); sg.addColorStop(0.7, '#4B3A78'); sg.addColorStop(1, '#F29E7E');
        g.fillStyle = sg; g.fillRect(0, 0, W, HZ);
        for (const s of stars) { g.fillStyle = `rgba(255,255,255,${(0.15 + night * 0.5) * (0.6 + Math.sin(t * 2 + s.ph) * 0.4)})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); }
        const my = lerp(HZ + 12, 46, easeOut(shown)), mr = 22;
        glow(g, 150, my, 110, '#FFE9B8', 0.25 + shown * 0.25 + clamp(1 - (t - doneAt) / 2.5) * 0.3);
        g.save(); g.beginPath(); g.rect(0, 0, W, HZ); g.clip();
        const mg = g.createRadialGradient(144, my - 6, 2, 150, my, mr); mg.addColorStop(0, '#FFFBEA'); mg.addColorStop(1, '#F4D9A0');
        g.fillStyle = mg; g.beginPath(); g.arc(150, my, mr, 0, TAU); g.fill();
        g.fillStyle = 'rgba(200,170,120,0.25)'; g.beginPath(); g.arc(142, my - 4, 4, 0, TAU); g.arc(158, my + 6, 3, 0, TAU); g.fill();
        g.restore();
        const sea = g.createLinearGradient(0, HZ, 0, H); sea.addColorStop(0, '#2E3570'); sea.addColorStop(1, '#0B1230');
        g.fillStyle = sea; g.fillRect(0, HZ, W, H - HZ);
        // The moon's path of light on the water.
        for (let y = HZ + 3; y < H; y += 5) {
          const k = (y - HZ) / (H - HZ), w = (16 + k * 70) * (0.4 + shown * 0.6) * (0.75 + 0.25 * Math.sin(t * 2.4 + y * 0.4));
          g.fillStyle = `rgba(255,236,190,${(0.12 + shown * 0.4) * (1 - k * 0.5)})`;
          g.fillRect(150 - w / 2 + Math.sin(t * 1.7 + y) * 4, y, w, 1.6);
        }
        for (const r of ripples) {
          const k = (t - r.t0) / 2.4, rad = 4 + k * 70;
          g.strokeStyle = `rgba(255,240,205,${0.6 * (1 - k)})`; g.lineWidth = 1.4 * (1 - k) + 0.3;
          g.beginPath(); g.ellipse(r.x, r.y, rad, rad * 0.22, 0, 0, TAU); g.stroke();
        }
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, HZ, W, 1);
      },
    };
  },
};

export const SCENE_IDS = Object.keys(SCENES);
export const sceneName = (id) => (SCENES[id] || SCENES.beads).name;

// ---- The whole screen around the picture: light that drifts, a ripple for each tap, a celebration at the end ----
// Drawn in screen pixels (CSS px), over a background whose colours are taken from the picture's own edges, so the
// picture melts into the screen.
class Ambient {
  constructor() { this.motes = []; this.ripples = []; this.party = []; this.rays = -9; this.t = 0; }
  fit(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    const n = Math.round(Math.min(60, (w * h) / 9000));
    this.motes = [...Array(n)].map(() => ({ x: R() * w, y: R() * h, r: 0.6 + R() * 1.8, v: 6 + R() * 16, ph: R() * TAU, dx: (R() - 0.5) * 8 }));
  }
  /** A soft dot of light, drawn once and reused for every mote. */
  sprite(color) {
    if (this.spr?.color === color) return this.spr.c;
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, rgba(color, 1)); gr.addColorStop(0.18, rgba(color, 0.8)); gr.addColorStop(0.4, rgba(color, 0.25)); gr.addColorStop(1, rgba(color, 0));
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.spr = { color, c };
    return c;
  }
  ripple(x, y) { this.ripples.push({ x, y, t0: this.t }); if (this.ripples.length > 8) this.ripples.shift(); }
  celebrate(cx, cy, colors) {
    this.rays = this.t; this.cx = cx; this.cy = cy;
    for (let i = 0; i < 90; i += 1) {
      this.party.push({ x: R() * this.w, y: -20 - R() * this.h * 0.6, vy: 60 + R() * 90, vx: (R() - 0.5) * 30, r: 2 + R() * 3.5, rot: R() * TAU, vr: (R() - 0.5) * 6,
        c: colors[i % colors.length], shape: i % 3 });
    }
  }
  update(dt) {
    this.t += dt;
    for (const m of this.motes) { m.y -= m.v * dt; m.x += Math.sin(this.t * 0.6 + m.ph) * m.dx * dt; if (m.y < -10) { m.y = this.h + 10; m.x = R() * this.w; } }
    this.ripples = this.ripples.filter((r) => this.t - r.t0 < 1.1);
    for (const p of this.party) { p.y += p.vy * dt; p.x += p.vx * dt + Math.sin(this.t * 3 + p.rot) * 0.6; p.rot += p.vr * dt; }
    this.party = this.party.filter((p) => p.y < this.h + 20);
  }
  draw(g, dark) {
    const t = this.t;
    const mote = dark ? '#FFF1C8' : '#FFFFFF';
    g.save(); g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    const sprite = this.sprite(mote);
    for (const m of this.motes) {
      g.globalAlpha = (dark ? 0.7 : 0.85) * (0.5 + 0.5 * Math.sin(t * 1.5 + m.ph));
      const r = m.r * 5; g.drawImage(sprite, m.x - r, m.y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
    g.restore();
    const big = Math.hypot(this.w, this.h);
    for (const r of this.ripples) {
      const k = (t - r.t0) / 1.1, e = easeOut(k);
      g.strokeStyle = `rgba(255,255,255,${0.35 * (1 - k)})`; g.lineWidth = 2.5 * (1 - k) + 0.5;
      g.beginPath(); g.arc(r.x, r.y, 10 + e * big * 0.55, 0, TAU); g.stroke();
      glow(g, r.x, r.y, 30 + e * 120, '#FFFFFF', 0.18 * (1 - k));
    }
    const rk = (t - this.rays) / 3.2;
    if (rk >= 0 && rk < 1) {
      const a = Math.sin(rk * Math.PI) * 0.22;
      g.save(); g.translate(this.cx, this.cy); g.rotate(t * 0.25); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i += 1) {
        g.rotate(TAU / 14);
        const gr = g.createLinearGradient(0, 0, big * 0.7, 0); gr.addColorStop(0, `rgba(255,230,160,${a})`); gr.addColorStop(1, 'rgba(255,230,160,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(big * 0.7, -big * 0.06); g.lineTo(big * 0.7, big * 0.06); g.closePath(); g.fill();
      }
      g.restore();
      glow(g, this.cx, this.cy, 160 + rk * 120, '#FFE6A0', a * 1.6);
    }
    for (const p of this.party) {
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c;
      if (p.shape === 0) { g.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9); } else if (p.shape === 1) { star4(g, 0, 0, p.r * 1.3); } else { g.beginPath(); g.arc(0, 0, p.r * 0.6, 0, TAU); g.fill(); }
      g.restore();
    }
  }
}

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');
const toHex = ([r, gg, b]) => `#${hex2(r)}${hex2(gg)}${hex2(b)}`;
const shade = ([r, gg, b], k) => [r * k, gg * k, b * k];

/** Draws one picture, a little way into its count, on a small canvas (the picture chooser's previews). */
export function drawThumb(canvas, id, w = 140) {
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1), h = (w * H) / W;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  const sc = (SCENES[id] || SCENES.beads).make();
  sc.fx = new FX();
  sc.init({ f: 0.7, count: 23, done: false, extra: false });
  let t = 0;
  for (let i = 0; i < 90; i += 1) { t += 1 / 30; sc.update(1 / 30, t); }
  const g = canvas.getContext('2d');
  g.setTransform((w / W) * dpr, 0, 0, (w / W) * dpr, 0, 0);
  sc.draw(g, t);
}

/**
 * A scene on a canvas. host: the element whose place and width the picture takes. backdrop (optional): an element
 * behind the whole screen; the canvas then fills it, the picture is drawn at host's place and blends into a
 * background of its own colours, and taps, ripples and celebrations use the whole screen. still: no motion
 * (animations off or reduced motion). Returns { show(id, info), tap(info, at), point(x, y), setStill(on), stop() }.
 * at: where the tap landed, in scene units ({ x, y }, may lie outside the picture), or null.
 */
export function createStage(host, { still = false, backdrop = null, onTone = null } = {}) {
  const layer = backdrop || host;
  const canvas = document.createElement('canvas');
  canvas.className = backdrop ? 'scene-canvas scene-full' : 'scene-canvas';
  layer.replaceChildren(canvas);
  const g = canvas.getContext('2d');
  const off = document.createElement('canvas');
  const og = off.getContext('2d', { willReadFrequently: true });
  const amb = new Ambient();
  let scene = null, fx = new FX(), raf = 0, last = 0, t = 0, quiet = still, lastF = 0, wasDone = false;
  let dpr = 1, cw = 0, ch = 0, rect = { x: 0, y: 0, w: 300, h: 250 };
  let pal = null, want = null, sampled = -9, tone = null;

  function measure() {
    if (!backdrop) { rect = { x: 0, y: 0, w: cw, h: ch }; return; }
    const lr = layer.getBoundingClientRect(), hr = host.getBoundingClientRect();
    rect = { x: hr.left - lr.left, y: hr.top - lr.top, w: hr.width, h: (hr.width * H) / W };
  }
  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    cw = layer.clientWidth || 300;
    ch = backdrop ? layer.clientHeight || 500 : (cw * H) / W;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
    amb.fit(cw, ch);
    measure();
  }
  /** The picture's colours down its left and right edges (5 points), to paint the screen around it. */
  function sample() {
    const w = off.width, h = off.height;
    if (w < 8 || h < 8) return;
    const ys = [2, h * 0.25, h * 0.5, h * 0.75, h - 3].map(Math.round);
    try {
      want = ys.map((y) => {
        const a = og.getImageData(2, y, 1, 1).data, b = og.getImageData(w - 3, y, 1, 1).data;
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      });
      if (!pal) pal = want.map((c) => [...c]);
      // Light or dark picture (the middle of its height), so the glass over it can follow.
      const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      const d = (lum(want[1]) + lum(want[2]) + lum(want[3])) / 3 < 125;
      if (d !== tone) { tone = d; onTone?.(d); }
    } catch { /* a canvas that cannot be read: keep the colours we have */ }
  }
  function step(dt) {
    t += dt; scene?.update(dt, t); fx.update(dt); amb.update(dt);
    if (pal && want) pal.forEach((c, i) => { for (let k = 0; k < 3; k += 1) c[k] += (want[i][k] - c[k]) * Math.min(1, dt * 3); });
  }
  function drawScene() {
    const ow = Math.max(1, Math.round(rect.w * dpr)), oh = Math.max(1, Math.round(rect.h * dpr));
    if (off.width !== ow || off.height !== oh) { off.width = ow; off.height = oh; }
    const s = (rect.w / W) * dpr;
    og.setTransform(s, 0, 0, s, 0, 0);
    og.globalCompositeOperation = 'source-over';
    scene.draw(og, t);
    if (t - sampled > 0.4 || !pal) { sampled = t; og.setTransform(1, 0, 0, 1, 0, 0); sample(); }
    if (backdrop) { // soften the picture's edges so it melts into the screen
      og.setTransform(1, 0, 0, 1, 0, 0);
      og.globalCompositeOperation = 'destination-in';
      const hz = og.createLinearGradient(0, 0, ow, 0);
      hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(0.14, '#000'); hz.addColorStop(0.86, '#000'); hz.addColorStop(1, 'rgba(0,0,0,0)');
      og.fillStyle = hz; og.fillRect(0, 0, ow, oh);
      const vt = og.createLinearGradient(0, 0, 0, oh);
      vt.addColorStop(0, 'rgba(0,0,0,0)'); vt.addColorStop(0.1, '#000'); vt.addColorStop(0.88, '#000'); vt.addColorStop(1, 'rgba(0,0,0,0)');
      og.fillStyle = vt; og.fillRect(0, 0, ow, oh);
      og.globalCompositeOperation = 'source-over';
    }
  }
  const dark = () => (pal ? pal[2][0] * 0.3 + pal[2][1] * 0.59 + pal[2][2] * 0.11 < 120 : false);
  function draw() {
    if (!scene) return;
    if (backdrop) measure();
    drawScene();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    if (backdrop && pal) {
      const stop = (y) => clamp(y / ch);
      const bg = g.createLinearGradient(0, 0, 0, ch);
      bg.addColorStop(0, toHex(shade(pal[0], 0.92)));
      pal.forEach((c, i) => bg.addColorStop(stop(rect.y + (i / 4) * rect.h), toHex(c)));
      bg.addColorStop(1, toHex(shade(pal[4], 0.8)));
      g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
      // The picture's light spills over the screen.
      glow(g, rect.x + rect.w / 2, rect.y + rect.h / 2, Math.max(cw, ch) * 0.6, toHex(pal[2]), 0.35);
      amb.draw(g, dark());
    }
    let sx = 0, sy = 0;
    if (fx.shake) { sx = (Math.random() - 0.5) * fx.shake; sy = (Math.random() - 0.5) * fx.shake; }
    g.drawImage(off, rect.x + sx, rect.y + sy, rect.w, rect.h);
    const s = rect.w / W;
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (rect.x + sx), dpr * (rect.y + sy));
    fx.draw(g);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (fx.flash) { g.fillStyle = `rgba(255,255,255,${fx.flash * 0.4})`; g.fillRect(0, 0, cw, ch); }
  }
  function frame(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now; step(dt); draw();
    raf = requestAnimationFrame(frame);
  }
  /** Without motion: run the scene forward until it rests, then draw it once. */
  const setFx = (f) => { fx = f; if (scene) scene.fx = f; };
  function settle() {
    for (let i = 0; i < 150; i += 1) { t += 1 / 30; scene?.update(1 / 30, t); }
    setFx(new FX()); amb.ripples = []; amb.party = []; amb.rays = -9;
    if (scene) { drawScene(); if (want) pal = want.map((c) => [...c]); }
    draw();
  }
  function start() { if (!raf && !quiet) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  const onVisible = () => { if (document.hidden) stop(); else if (scene) start(); };
  document.addEventListener('visibilitychange', onVisible);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { resize(); draw(); }) : null;
  ro?.observe(layer); if (backdrop) ro?.observe(host);
  const toScreen = (at) => ({ x: rect.x + (at.x / W) * rect.w, y: rect.y + (at.y / H) * rect.h });

  return {
    show(id, info) {
      resize();
      scene = (SCENES[id] || SCENES.beads).make();
      setFx(new FX());
      scene.init(info); lastF = info.f; wasDone = info.done; pal = null; want = null; sampled = -9;
      if (quiet) settle(); else { draw(); start(); }
    },
    tap(info, at) {
      if (!scene) return;
      if (info.f + 1e-9 < lastF && !info.extra) { // free counting went round: start the picture again, with a burst
        scene.init(info);
        fx.burst(W / 2, H / 2, { n: 24, shape: 'star', color: ['#FFE38A', '#FFFFFF'], speed: 120, gravity: 0, life: 1 });
      } else {
        scene.tap(info, fx, at);
      }
      lastF = info.f;
      const x = at ? at.x : W / 2 + (Math.random() - 0.5) * 60, y = at ? at.y : H * 0.3 + (Math.random() - 0.5) * 20;
      fx.text(x, y - 14, '+1', '#FFFFFF');
      if (info.extra) fx.burst(x, y, { n: 8, shape: 'star', color: ['#FFE38A', '#FFFFFF'], speed: 70, gravity: 0, life: 0.7 });
      if (backdrop && !quiet) {
        const p = toScreen({ x, y });
        amb.ripple(p.x, p.y);
        if (info.done && !wasDone) amb.celebrate(rect.x + rect.w / 2, rect.y + rect.h / 2, ['#FFD66B', '#FFF4D0', '#FF9BB3', '#8CE6C8', '#B9A6FF']);
      }
      wasDone = info.done;
      if (quiet) settle();
    },
    /** Scene units for a point on the screen (a pointer event's clientX/clientY); it may lie outside the picture. */
    point(cx, cy) {
      measure();
      const lr = layer.getBoundingClientRect();
      return { x: ((cx - lr.left - rect.x) / rect.w) * W, y: ((cy - lr.top - rect.y) / rect.h) * H };
    },
    setStill(on) { quiet = on; if (on) { stop(); settle(); } else start(); },
    stop() { stop(); ro?.disconnect(); document.removeEventListener('visibilitychange', onVisible); },
  };
}
