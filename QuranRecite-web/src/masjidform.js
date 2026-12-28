// Buttons, cards, fields and messages shared by the masjid desk's screens.
import { icon } from './icons.js';
import { el } from './masjidui.js';
import { t, say } from './masjidtext.js';

export const btn = (cls, ic, label, onclick) => { const b = el('button', cls); b.type = 'button'; if (ic) b.innerHTML = icon(ic); b.append(el('span', '', label)); b.onclick = onclick; return b; };
export const card = (title, ...kids) => { const c = el('section', 'card'); if (title) c.append(el('h2', '', title)); c.append(...kids); return c; };
export const note = () => { const p = el('p', 'say'); p.setAttribute('role', 'status'); p.show = (x, kind = 'ok') => { p.className = `say ${kind}`; p.textContent = x; }; return p; };
let n = 0;
/** A label and its control. */
export function field(label, input, kids = []) { input.id ||= `f${n += 1}`; const l = el('label', '', label); l.htmlFor = input.id; return [l, input, ...kids]; }
export const input = (value = '', props = {}) => Object.assign(el('input'), { value, ...props });
export const select = (options, value) => { const s = el('select'); s.append(...options.map(([v, x]) => Object.assign(el('option', '', x), { value: v }))); s.value = value; return s; };
export const check = (label, on = false) => { const l = el('label', 'check'); const i = Object.assign(el('input'), { type: 'checkbox', checked: on }); l.append(i, ` ${label}`); l.input = i; return l; };
/** Runs a server call from a button: off while it runs, and says what went wrong. */
export async function run(b, p, work) { b.disabled = true; p.show(t('working')); try { await work(); } catch (e) { p.show(say(e.message), 'error'); } b.disabled = false; }
export async function shareText(text, p) {
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); p.show(t('copied')); } catch { /* the link is on the page to copy */ }
}
