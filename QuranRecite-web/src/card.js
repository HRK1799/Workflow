// The emergency card page (card.html): shows the details packed in its address, with buttons to call.
import { decodeCard, telHref } from './emergency.js';

const d = decodeCard(location.hash);
const body = document.getElementById('body');
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

if (d) {
  const parts = [];
  if (d.n) { parts.push(el('h1', { textContent: d.n })); document.title = `${d.n}: emergency card`; }
  if (d.b) parts.push(el('div', { className: 'blood' }, el('b', { textContent: d.b }), el('span', { textContent: 'Blood group' })));
  const rows = [];
  const row = (label, ...value) => rows.push(el('div', {}, el('dt', { textContent: label }), el('dd', {}, ...value)));
  if (d.e && (d.e.n || d.e.p)) {
    const who = [d.e.n, d.e.r && `(${d.e.r})`].filter(Boolean).join(' ');
    row('Emergency contact', who || d.e.p, ...(d.e.p && who ? [el('br'), d.e.p] : []), ...(d.e.p ? [el('a', { className: 'call', href: telHref(d.e.p), textContent: d.e.n ? `Call ${d.e.n.split(' ')[0]}` : 'Call' })] : []));
  }
  if (d.m) row('Medical notes', d.m);
  if (d.a != null) row('Age', d.y && d.y !== new Date().getFullYear() ? `${d.a} in ${d.y}` : String(d.a));
  if (d.l) row('City', d.l);
  if (d.p) row('Phone', d.p, el('a', { className: 'call quiet', href: telHref(d.p), textContent: 'Call' }));
  if (rows.length) parts.push(el('dl', {}, ...rows));
  body.replaceChildren(...parts);
}
