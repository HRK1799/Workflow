// Build the Solar System, for kids: drag the Sun and the planets from the tray onto the board, or tap one and then
// tap where it goes (or pick a ring from the buttons). Placed planets orbit; tapping one tells a fact.
import { BODIES, RINGS, ringRadius, orbitSeconds, byId, slotAt, place, complete, loadPlaced, savePlaced, shuffled } from './solar.js';

const reducedMotion = () => Boolean(matchMedia?.('(prefers-reduced-motion: reduce)').matches);
let toastTimer = null;
function celebrate(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  navigator.vibrate?.([18, 60, 18]);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

/** A body drawn at (0, 0) with radius r; prefix keeps its gradient id unique in the page. */
function bodyMarkup(b, r, prefix) {
  const g = `${prefix}-${b.id}`;
  const ring = b.rings ? `<ellipse rx="${r * 1.9}" ry="${r * 0.55}" fill="none" stroke="#CDB57A" stroke-width="${r * 0.28}" transform="rotate(-20)" opacity="0.9"/>` : '';
  const land = b.id === 'earth' ? `<path d="M${-r * 0.5} ${-r * 0.3}q${r * 0.4} ${-r * 0.4} ${r * 0.7} 0t${r * 0.2} ${r * 0.6}q${-r * 0.5} ${r * 0.2} ${-r * 0.9} -${r * 0.6}z" fill="#3FB66B"/>` : '';
  const bands = b.id === 'jupiter' ? `<path d="M${-r} ${-r * 0.25}h${2 * r}M${-r} ${r * 0.3}h${2 * r}" stroke="#B07A4B" stroke-width="${r * 0.18}" opacity="0.7"/>` : '';
  const glow = b.ring === null ? `<circle r="${r * 1.45}" fill="${b.color}" opacity="0.22"/>` : '';
  return `<defs><radialGradient id="${g}" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.35" stop-color="${b.color}"/><stop offset="1" stop-color="${b.glow}"/></radialGradient>
    <clipPath id="${g}-c"><circle r="${r}"/></clipPath></defs>${glow}
    <circle r="${r}" fill="url(#${g})"/><g clip-path="url(#${g}-c)">${land}${bands}</g>${ring}`;
}
/** A small picture of a body for the tray and the drag ghost. */
function bodyIcon(b, prefix) {
  const r = b.ring === null ? 16 : Math.max(7, Math.min(15, b.size * 1.25));
  const s = Math.ceil(b.rings ? r * 2.1 : b.ring === null ? r * 1.5 : r) + 1;
  return `<svg viewBox="${-s} ${-s} ${2 * s} ${2 * s}" aria-hidden="true">${bodyMarkup(b, r, prefix)}</svg>`;
}

function init() {
  const board = $('board');
  let placed = loadPlaced();
  let selected = '';
  let tray = shuffled();
  let ghostN = 0;
  let justPlaced = '';

  // ---- The board: stars, the rings, the slots ----
  const stars = Array.from({ length: 60 }, (_, i) => {
    const a = (i * 137.5 * Math.PI) / 180, d = 30 + ((i * 53) % 170);
    return `<circle cx="${(Math.cos(a) * d).toFixed(1)}" cy="${(Math.sin(a) * d).toFixed(1)}" r="${i % 7 ? 0.6 : 1.1}" fill="#fff" opacity="${0.3 + (i % 5) * 0.12}"/>`;
  }).join('');
  board.innerHTML = `<rect x="-200" y="-200" width="400" height="400" rx="24" fill="#0B1030"/>${stars}
    <g id="rings">${Array.from({ length: RINGS }, (_, i) => `<circle class="ring" data-ring="${i}" r="${ringRadius(i)}"/>`).join('')}
    <circle class="ring sun-slot" data-ring="sun" r="22"/></g><g id="bodies"></g>`;

  function renderBoard() {
    const g = $('bodies');
    g.replaceChildren();
    for (const id of placed) {
      const b = byId(id);
      const item = document.createElementNS(NS, 'g');
      item.classList.add('body');
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');
      item.setAttribute('aria-label', `${b.name}: tell me about it`);
      if (b.ring === null) {
        item.innerHTML = bodyMarkup(b, b.size, 'sb');
      } else {
        const start = (b.ring * 97) % 360;
        item.innerHTML = `<g class="orbit" style="animation-duration:${orbitSeconds(b.ring)}s"><g transform="rotate(${start})"><g transform="translate(${ringRadius(b.ring)} 0)">${bodyMarkup(b, b.size, 'sb')}</g></g></g>`;
      }
      if (id === justPlaced) item.classList.add('pop');
      const tell = (e) => { e.stopPropagation(); showFact(b); };
      item.addEventListener('click', tell);
      item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tell(e); } });
      g.append(item);
    }
    for (const c of board.querySelectorAll('.ring')) {
      const r = c.dataset.ring === 'sun' ? 'sun' : Number(c.dataset.ring);
      c.classList.toggle('filled', BODIES.some((b) => (b.ring ?? 'sun') === r && placed.includes(b.id)));
    }
    board.classList.toggle('still', reducedMotion());
  }

  function renderTray() {
    const left = tray.filter((id) => !placed.includes(id));
    $('tray').replaceChildren(...left.map((id) => {
      const b = byId(id);
      const btn = document.createElement('button');
      btn.className = 'pick';
      btn.dataset.id = id;
      btn.setAttribute('aria-pressed', String(selected === id));
      btn.innerHTML = `${bodyIcon(b, 'st')}<span></span>`;
      btn.querySelector('span').textContent = b.name;
      btn.addEventListener('pointerdown', (e) => startDrag(e, id, btn));
      btn.addEventListener('click', (e) => { if (e.detail === 0) select(id); }); // keyboard
      return btn;
    }));
    $('trayDone').hidden = left.length > 0;
    const n = placed.length;
    $('count').textContent = `${n} of ${BODIES.length} in place`;
    $('slots').hidden = !selected;
    if (selected) $('slotsLabel').textContent = `Where does ${byId(selected).name} go?`;
  }

  function render() { renderBoard(); renderTray(); $('done').hidden = !complete(placed); }

  function say(text, kind = '') {
    const m = $('msg');
    m.textContent = text;
    m.className = `msg ${kind}`;
  }
  function showFact(b) {
    $('factName').textContent = b.ring === null ? 'The Sun' : `${b.name} · the ${ORDINAL[b.ring]} planet from the Sun`;
    $('factText').textContent = b.fact;
    $('fact').hidden = false;
  }

  function select(id) {
    selected = selected === id ? '' : id;
    if (selected) say(`Now tap where ${byId(id).name} goes on the board.`);
    else say('');
    renderTray();
  }

  function tryPlace(id, slot) {
    const r = place(placed, id, slot);
    if (r.ok) {
      const was = complete(placed);
      placed = r.placed; justPlaced = id; selected = '';
      savePlaced(placed);
      navigator.vibrate?.(15);
      const b = byId(id);
      say(b.ring === null ? 'The Sun is in the middle. Great start!' : `Yes! ${b.name} is the ${ORDINAL[b.ring]} planet from the Sun.`, 'good');
      showFact(b);
      render();
      justPlaced = '';
      if (!was && complete(placed)) celebrate('You built the Solar System! 🎉');
      return true;
    }
    if (r.hint) { say(r.hint, 'try'); navigator.vibrate?.([10, 40, 10]); }
    return false;
  }

  /** The slot under a point on the screen, or null. */
  function slotFromScreen(x, y) {
    const m = board.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(x, y).matrixTransform(m.inverse());
    if (Math.abs(p.x) > 200 || Math.abs(p.y) > 200) return null;
    return slotAt(p.x, p.y);
  }
  function hover(slot) {
    for (const c of board.querySelectorAll('.ring')) c.classList.toggle('hover', String(slot) === c.dataset.ring);
  }

  // ---- Dragging from the tray (a short press without moving selects instead) ----
  function startDrag(e, id, btn) {
    if (e.button > 0) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY;
    let ghost = null;
    btn.setPointerCapture?.(e.pointerId);
    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!ghost) {
        ghost = document.createElement('div');
        ghost.className = 'ghost';
        ghost.innerHTML = bodyIcon(byId(id), `sg${++ghostN}`);
        document.body.append(ghost);
        btn.classList.add('dragging');
      }
      ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`;
      hover(slotFromScreen(ev.clientX, ev.clientY));
    };
    const up = (ev) => {
      btn.removeEventListener('pointermove', move);
      btn.removeEventListener('pointerup', up);
      btn.removeEventListener('pointercancel', up);
      hover(null);
      if (!ghost) { if (ev.type === 'pointerup') select(id); return; }
      btn.classList.remove('dragging');
      const slot = ev.type === 'pointerup' ? slotFromScreen(ev.clientX, ev.clientY) : null;
      if (slot !== null && tryPlace(id, slot)) { ghost.remove(); return; }
      if (slot === null) say(`Drop ${byId(id).name} on the board.`);
      // Back to the tray.
      const home = btn.getBoundingClientRect();
      ghost.classList.add('back');
      ghost.style.transform = `translate(${home.left + home.width / 2}px, ${home.top + home.height / 2 - 8}px)`;
      setTimeout(() => ghost.remove(), 260);
    };
    btn.addEventListener('pointermove', move);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
  }

  // Tap-to-place on the board.
  board.addEventListener('click', (e) => {
    if (!selected) { if (placed.length < BODIES.length) say('Pick the Sun or a planet below, then put it on the board.'); return; }
    const slot = slotFromScreen(e.clientX, e.clientY);
    if (slot !== null) tryPlace(selected, slot);
  });

  // Slot buttons: the same choice without aiming, for small fingers and keyboards.
  $('slotBtns').replaceChildren(...['sun', ...Array.from({ length: RINGS }, (_, i) => i)].map((slot) => {
    const b = document.createElement('button');
    b.textContent = slot === 'sun' ? 'Middle' : String(slot + 1);
    b.setAttribute('aria-label', slot === 'sun' ? 'The middle' : `Ring ${slot + 1} from the middle`);
    b.onclick = () => { if (selected) tryPlace(selected, slot); };
    return b;
  }));

  $('reset').onclick = () => {
    if (placed.length && !confirm('Take everything off the board and start again?')) return;
    placed = []; selected = ''; tray = shuffled();
    savePlaced(placed);
    $('fact').hidden = true;
    say('');
    render();
  };
  $('again').onclick = () => { placed = []; selected = ''; tray = shuffled(); savePlaced(placed); $('fact').hidden = true; show(); window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); };

  function show() { render(); if (!placed.length) say('Start with the Sun: drag it to the middle of the board.'); }
  show();
}

init();
