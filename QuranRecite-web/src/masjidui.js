// Pieces shared by the masjid page and the masjid desk.
import { t, dateText } from './masjidtext.js';
import { DAILY, clock, dayTimes, timesOn, minutes } from './masjidtimes.js';

export const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The day's jamaat times as a table; `next` (from nextJamaat) is marked. */
export function timesTable(m, date, next = null) {
  const times = timesOn(m, date);
  const table = el('table', 'mj-times');
  const row = (k, value, small, on) => {
    const tr = el('tr', on ? 'now' : '');
    const th = el('th', '', t(k)); th.scope = 'row';
    if (small) th.append(el('small', '', small));
    const td = el('td'); const b = el('bdi', '', value); td.append(b);
    tr.append(th, td);
    return tr;
  };
  const on = (k) => Boolean(next && !next.tomorrow && next.k === k);
  table.append(...dayTimes(m, date).map((x) => row(x.k, clock(x.min), x.k === 'maghrib' && times.maghrib.after != null ? t('afterSunset', times.maghrib.after) : '', on(x.k))),
    row('jumuah', times.jumuah.map((x) => clock(minutes(x))).join(', ') || t('noJumuah'), '', on('jumuah')));
  return table;
}
/** A planned change: its date and only the times that will be different. */
export function planBox(m, plan) {
  const show = (k, v) => (k === 'jumuah' ? v.map((x) => clock(minutes(x))).join(', ') || t('noJumuah') : typeof v === 'object' ? t('afterSunset', v.after) : clock(minutes(v)));
  const box = el('div', 'mj-plan');
  const ul = el('ul');
  ul.append(...[...DAILY, 'jumuah'].filter((k) => !same(m.times[k], plan.times[k])).map((k) => { const li = el('li', '', `${t(k)}: `); li.append(el('bdi', '', show(k, plan.times[k]))); return li; }));
  box.append(el('b', '', t('changesFrom', dateText(plan.from))), ul);
  return box;
}
