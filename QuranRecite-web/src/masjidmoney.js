// How a masjid's accounts look: amounts, a month's totals by type (on the public page, on the desk and as a picture),
// and the yearly file for the auditor. Amounts come from the server in paise.
import { el } from './masjidui.js';
import { t, getLang, dateText } from './masjidtext.js';

export const FUNDS = ['general', 'building', 'zakat'];
export const IN = ['friday', 'box', 'donation', 'rentIn', 'zakat', 'difference', 'otherIn'];
export const OUT = ['salaries', 'power', 'repairs', 'supplies', 'building', 'classes', 'help', 'rentOut', 'bankFees', 'difference', 'otherOut'];
/** Paise as rupees, grouped the Indian way: ₹1,25,000 or ₹1,250.50. */
export const rupees = (p) => `${p < 0 ? '−' : ''}₹${(Math.abs(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const fundName = (f) => t({ building: 'buildingFund', zakat: 'zakatFund' }[f] ?? 'general');
export const catName = (c) => t(c === 'classes' ? 'classesOut' : c);
export const monthName = (m) => dateText(`${m}-15`, { month: 'long', year: 'numeric' });
export const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
/** A side's types with money, largest first. */
export const sorted = (side) => Object.entries(side).sort((a, b) => b[1] - a[1]);

/** One fund's month as a table: start, in by type, out by type, end. */
export function fundTable(f, name) {
  const table = el('table', 'mj-times mj-money');
  if (name) table.append(el('caption', '', name));
  const row = (label, n, cls = '') => { const tr = el('tr', cls); const th = el('th', '', label); th.scope = 'row'; const td = el('td'); td.append(el('bdi', '', n)); tr.append(th, td); table.append(tr); };
  row(t('atStart'), rupees(f.start), 'line');
  row(t('totalIn'), rupees(sum(f.in)), 'total in'); for (const [k, n] of sorted(f.in)) row(catName(k), rupees(n), 'part');
  row(t('totalOut'), rupees(sum(f.out)), 'total out'); for (const [k, n] of sorted(f.out)) row(catName(k), rupees(n), 'part');
  row(t('atEnd'), rupees(f.end), 'line');
  return table;
}
/** A month: each fund that has money, whether it is closed, and how many corrections it has. */
export function monthView(m) {
  const box = el('div');
  const used = FUNDS.filter((k) => m.funds[k] && (k === 'general' || m.funds[k].start || m.funds[k].end || sum(m.funds[k].in) || sum(m.funds[k].out)));
  box.append(el('span', `mj-tag${m.closed ? '' : ' wait'}`, t(m.closed ? 'mClosed' : 'mOpen')), ...used.map((k) => fundTable(m.funds[k], used.length > 1 ? fundName(k) : '')));
  if (m.fixes) box.append(el('p', 'note', t('fixes', m.fixes)));
  return box;
}
export function monthPicker(months, value, onchange) {
  const s = el('select'); s.setAttribute('aria-label', t('month'));
  s.append(...months.map((m) => Object.assign(el('option', '', monthName(m.month)), { value: m.month })));
  s.value = value; s.onchange = () => onchange(s.value);
  return s;
}
/** The public page's card. */
export function accountsCard(a, month, onMonth) {
  const c = el('section', 'card'), body = el('div');
  const show = (k) => body.replaceChildren(monthView(a.months.find((m) => m.month === k) ?? a.months[0]));
  const now = a.months.some((m) => m.month === month) ? month : a.months[0].month;
  c.append(el('h2', '', t('accounts')), monthPicker(a.months, now, (k) => { onMonth(k); show(k); }), body, el('p', 'note', t('openAcc')));
  show(now);
  return c;
}

/** A month as a picture for WhatsApp (1080 wide). Totals by type only, as on the public page. Returns a canvas. */
export async function drawMonth(m, name) {
  const lang = getLang(), W = 1080, M = 70, rtl = lang === 'ur';
  const family = '"Plus Jakarta Sans", "Noto Sans Devanagari", "Noto Nastaliq Urdu", sans-serif';
  const words = `${name} ${t('picTitle', monthName(m.month))} ${t('totalIn')} ${t('totalOut')}`;
  await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 40px ${family}`, words))).catch(() => {});
  const funds = FUNDS.filter((k) => m.funds[k] && (k === 'general' || m.funds[k].start || m.funds[k].end || sum(m.funds[k].in) || sum(m.funds[k].out)));
  const rows = [];
  for (const k of funds) {
    const f = m.funds[k];
    if (funds.length > 1) rows.push(['fund', fundName(k)]);
    rows.push(['line', t('atStart'), f.start], ['in', t('totalIn'), sum(f.in)], ...sorted(f.in).map(([c, n]) => ['part', catName(c), n]), ['out', t('totalOut'), sum(f.out)], ...sorted(f.out).map(([c, n]) => ['part', catName(c), n]), ['line', t('atEnd'), f.end]);
  }
  const H = { fund: 90, line: 74, in: 78, out: 78, part: 60 }, top = 330;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: top + rows.reduce((a, r) => a + H[r[0]], 0) + 150 });
  const x = c.getContext('2d');
  const fit = (s, size, weight, width) => { do { x.font = `${weight} ${size}px ${family}`; size -= 2; } while (x.measureText(s).width > width && size > 20); };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#1F6B42'; x.fillRect(0, 0, W, 270);
  x.textAlign = 'center'; x.fillStyle = '#fff'; fit(name, 60, 700, W - 2 * M); x.fillText(name, W / 2, 120);
  x.fillStyle = '#DDF0E4'; const sub = t('picTitle', monthName(m.month)); fit(sub, 42, 500, W - 2 * M); x.fillText(sub, W / 2, 205);
  let y = top;
  for (const [kind, label, n] of rows) {
    const h = H[kind], base = y + h * 0.64, inset = kind === 'part' ? 34 : 0;
    if (kind === 'fund') { x.fillStyle = '#1F6B42'; x.textAlign = rtl ? 'right' : 'left'; fit(label, 38, 700, W - 2 * M); x.fillText(label, rtl ? W - M : M, base); y += h; continue; }
    if (kind !== 'part') { x.fillStyle = { line: '#F1F4F2', in: '#E1F1E7', out: '#FCEBDD' }[kind]; x.fillRect(M - 24, y + 4, W - 2 * M + 48, h - 8); }
    x.fillStyle = kind === 'part' ? '#4B5B52' : '#17261E';
    const weight = kind === 'part' ? 500 : 700, size = kind === 'part' ? 32 : 36;
    x.textAlign = rtl ? 'right' : 'left'; x.direction = rtl ? 'rtl' : 'ltr'; fit(label, size, weight, 560); x.fillText(label, rtl ? W - M - inset : M + inset, base);
    x.textAlign = rtl ? 'left' : 'right'; x.direction = 'ltr'; fit(rupees(n), size, weight, 330); x.fillText(rupees(n), rtl ? M : W - M, base);
    y += h;
  }
  x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = 'center'; x.fillStyle = '#5B6B62';
  const foot = t(m.closed ? 'mClosed' : 'mOpen'); fit(foot, 28, 500, W - 2 * M); x.fillText(foot, W / 2, y + 60);
  x.direction = 'ltr'; x.fillStyle = '#1F6B42'; x.font = `700 28px ${family}`; x.fillText('Read Quran', W / 2, y + 108);
  return c;
}

/** The approved entries as a CSV that Excel opens in any of the three scripts. In English, for the auditor. */
export function csv(entries) {
  // A cell that a spreadsheet would run as a formula is made plain text.
  const cell = (v) => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const FUND = { general: 'General', building: 'Building', zakat: 'Zakat' };
  const EN = { open: 'Opening balance', in: 'Money in', out: 'Money out', move: 'Moved' };
  const signed = (e) => (e.kind === 'out' ? -e.amount : e.kind === 'move' ? 0 : e.amount) / 100;
  const cash = (e) => (e.kind === 'move' ? (e.how === 'cash' ? -e.amount : e.amount) / 100 : e.how === 'cash' ? signed(e) : 0);
  const bank = (e) => (e.kind === 'move' ? (e.how === 'bank' ? -e.amount : e.amount) / 100 : e.how === 'bank' ? signed(e) : 0);
  const rows = [['No.', 'Date', 'Kind', 'Type', 'Fund', 'Cash (Rs)', 'Bank (Rs)', 'Note', 'Counted by', 'Entered by', 'Approved by', 'Corrects no.', 'Bill files'],
    ...entries.map((e) => [e.id, e.date, EN[e.kind], CAT_EN[e.cat] ?? '', FUND[e.fund], cash(e), bank(e), e.note, e.counted.join(' and '), e.name, e.byName, e.cancels ?? '', e.bills.join('; ')])];
  return `\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
const CAT_EN = { friday: 'Friday collection', box: 'Donation box', donation: 'Donations', rentIn: 'Rent received', zakat: 'Zakat', difference: 'Cash difference', otherIn: 'Other money in', salaries: 'Salaries', power: 'Electricity and water',
  repairs: 'Repairs', supplies: 'Cleaning and supplies', building: 'Building work', classes: 'Classes and books', help: 'Help for people in need', rentOut: 'Rent paid', bankFees: 'Bank charges', otherOut: 'Other expenses' };
