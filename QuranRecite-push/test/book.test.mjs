// The accounts' rules (src/book.js) on a real SQLite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { BookStore, cleanEntry, paise, nextMonth } from '../src/book.js';

const sql = () => { const db = new DatabaseSync(':memory:'); return { exec: (q, ...a) => db.prepare(q).all(...a) }; };
const at = (d) => Date.parse(`${d}T12:00:00+05:30`);
const NOW = at('2026-12-28');
const E = { kind: 'out', cat: 'power', fund: 'general', how: 'cash', amount: '500', date: '2026-12-20' };
const start = (over = {}) => { const b = new BookStore(sql()); b.setup({ start: '2026-12', billLimit: '2000', opening: { general: { cash: '1000', bank: '5000' } }, ...over }, 'lead', 'Imran', NOW); return b; };
const ready = (over) => { const b = start(over); for (const e of b.view('', NOW).waiting) b.approve(e.id, 'lead2', 'Salim', NOW); return b; };
const put = (b, over, who = 'helper', now = NOW) => { const id = b.enter({ ...E, ...over }, who, 'Yusuf', true, now); b.approve(id, 'lead', 'Imran', now); return id; };
const last = (b, now = NOW) => b.months(new Date(now).toISOString().slice(0, 7)).at(-1);

test('rupees are read exactly', () => {
  assert.equal(paise('1,25,000.50'), 12500050); assert.equal(paise('₹ 10.1'), 1010); assert.equal(paise('0.07'), 7);
  for (const v of ['', '0', '-5', '1.234', 'abc', '1e5', '9999999999']) assert.throws(() => paise(v), /rupees/, v);
  assert.equal(nextMonth('2026-12'), '2027-01');
});
test('an entry needs its date, type, two counters for collections and a bill over the limit', () => {
  const c = (over) => cleanEntry({ ...E, ...over }, { now: NOW, billLimit: 200000, files: true });
  assert.throws(() => c({ date: '2026-12-29' }), /after today/); assert.throws(() => c({ date: '2026-02-30' }), /choose the date/);
  assert.throws(() => c({ cat: 'friday' }), /what it was for/); assert.throws(() => c({ how: '' }), /cash or bank/);
  const f = { kind: 'in', cat: 'friday' };
  assert.throws(() => c(f), /two people/); assert.throws(() => c({ ...f, counted: ['Ali', 'ali '] }), /two people/);
  assert.deepEqual(c({ ...f, counted: ['Ali', 'Omar'] }).counted, ['Ali', 'Omar']);
  assert.equal(c({ amount: '2000' }).amount, 200000); assert.throws(() => c({ amount: '2000.01' }), /photo of the bill/);
  assert.throws(() => c({ cat: 'otherOut' }), /few words/);
  assert.equal(c({ kind: 'in', cat: 'zakat', fund: 'general' }).fund, 'zakat');
  assert.throws(() => c({ kind: 'in', cat: 'donation', fund: 'zakat' }), /only zakat/); assert.throws(() => c({ cat: 'building', fund: 'zakat' }), /apart/);
});
test('nobody approves their own entry, and only approved ones count', () => {
  const b = start();
  assert.equal(last(b).funds.general.end, 0);
  const [o] = b.view('', NOW).waiting;
  assert.throws(() => b.approve(o.id, 'lead', 'Imran', NOW), /someone else/); assert.throws(() => b.decline(o.id, 'no good', 'lead', 'Imran', NOW), /someone else/);
  for (const e of b.view('', NOW).waiting) b.approve(e.id, 'lead2', 'Salim', NOW);
  assert.throws(() => b.approve(o.id, 'lead2', 'Salim', NOW), /already dealt/);
  const id = b.enter(E, 'helper', 'Yusuf', true, NOW);
  assert.equal(last(b).funds.general.end, 600000);
  b.approve(id, 'lead', 'Imran', NOW);
  const m = last(b);
  assert.deepEqual([m.funds.general.start, m.funds.general.out.power, m.funds.general.end, m.cash, m.bank], [600000, 50000, 550000, 50000, 500000]);
  assert.throws(() => b.decline(b.enter(E, 'helper', 'Y', true, NOW), '', 'lead', 'I', NOW), /write why/);
});
test('moving cash to the bank is neither income nor expense', () => {
  const b = ready(); put(b, { kind: 'move', how: 'cash', amount: '400' });
  const m = last(b);
  assert.deepEqual([m.cash, m.bank, m.funds.general.end, m.funds.general.in, m.funds.general.out], [60000, 540000, 600000, {}, {}]);
});
test('a mistake is corrected, never removed: both entries stay', () => {
  const b = ready(), id = put(b, { amount: '900' });
  assert.throws(() => b.correct(id, '', 'helper', 'Y', NOW), /what was wrong/);
  const fix = b.correct(id, 'It was 90, not 900', 'helper', 'Y', NOW);
  assert.throws(() => b.correct(id, 'again', 'lead2', 'S', NOW), /already being corrected/);
  assert.equal(last(b).funds.general.out.power, 90000);
  b.approve(fix, 'lead', 'Imran', NOW);
  assert.equal(last(b).funds.general.out.power, undefined); assert.equal(last(b).fixes, 1);
  assert.throws(() => b.correct(fix, 'undo it', 'lead', 'I', NOW), /cannot be corrected/);
  assert.equal(b.view('2026-12', NOW).entries.filter((e) => [id, fix].includes(e.id)).length, 2);
});
test('zakat stays apart and cannot be overspent', () => {
  const b = ready(); const z = put(b, { kind: 'in', cat: 'zakat', amount: '300' });
  assert.throws(() => put(b, { cat: 'help', fund: 'zakat', amount: '301' }), /zakat fund does not/);
  put(b, { cat: 'help', fund: 'zakat', amount: '200' });
  const m = last(b);
  assert.deepEqual([m.funds.zakat.end, m.funds.general.end], [10000, 600000]);
  const fix = b.correct(z, 'wrong type', 'helper', 'Y', NOW);
  assert.throws(() => b.approve(fix, 'lead', 'I', NOW), /zakat fund does not/);
});
test('a month closes only when it is over, nothing waits and the balances match; then it is locked', () => {
  const b = ready(), jan = at('2027-01-03'), close = { month: '2026-12', cash: '500', bank: '5000' };
  const id = put(b, {});
  assert.equal(b.closable(NOW), null); assert.throws(() => b.close(close, 'lead', 'I', NOW), /in order/);
  const w = b.enter({ ...E, amount: '10' }, 'helper', 'Y', true, jan);
  assert.throws(() => b.close(close, 'lead', 'I', jan), /still wait/); b.withdraw(w, 'helper', jan);
  assert.throws(() => b.close({ ...close, cash: '499' }, 'lead', 'I', jan), /cash does not match/); assert.throws(() => b.close({ ...close, bank: '1' }, 'lead', 'I', jan), /bank balance/);
  b.close(close, 'lead', 'I', jan);
  assert.throws(() => b.enter(E, 'helper', 'Y', true, jan), /closed/);
  const was = JSON.stringify(b.months('2026-12'));
  const fix = b.correct(id, 'wrong bill', 'helper', 'Y', jan); b.approve(fix, 'lead', 'I', jan);
  assert.equal(JSON.stringify(b.months('2026-12')), was, 'the closed month does not change');
  assert.equal(b.months('2027-01').at(-1).funds.general.out.power, -50000);
  assert.equal(b.months('2027-01').at(-1).funds.general.start, 550000);
  assert.equal(b.closable(jan), null);
});
test('the public sees totals by type, and only when the masjid shows them', () => {
  const b = start(); assert.equal(b.open(NOW), null);
  for (const e of b.view('', NOW).waiting) b.approve(e.id, 'lead2', 'Salim', NOW);
  b.addBill({ key: 'k1', uid: 'helper', name: 'bill.jpg', type: 'image/jpeg', kind: 'image', at: NOW });
  put(b, { cat: 'salaries', note: 'Imam sahib December', amount: '3000', bills: ['k1'] });
  put(b, { kind: 'in', cat: 'friday', counted: ['Ali', 'Omar'] });
  const o = b.open(NOW), s = JSON.stringify(o);
  for (const x of ['Imam', 'Ali', 'Yusuf', 'Salim', 'k1', 'bill', 'helper', 'cash', 'bank']) assert.ok(!s.includes(x), x);
  assert.deepEqual(o.months[0].funds.general.out, { salaries: 300000 }); assert.equal(o.months[0].funds.zakat, undefined);
  b.change({ public: false }); assert.equal(b.open(NOW), null);
});
test('bills belong to the one who added them and to one entry; a repeated send is one entry', () => {
  const b = ready(); b.addBill({ key: 'k1', uid: 'helper', name: 'b', type: 'image/jpeg', kind: 'image', at: NOW });
  assert.throws(() => b.enter({ ...E, bills: ['k1'] }, 'lead', 'I', true, NOW), /attached/);
  const id = b.enter({ ...E, bills: ['k1'], ref: 'abcd-1234' }, 'helper', 'Y', true, NOW);
  assert.equal(b.enter({ ...E, bills: ['k1'], ref: 'abcd-1234' }, 'helper', 'Y', true, NOW), id);
  assert.throws(() => b.enter({ ...E, bills: ['k1'] }, 'helper', 'Y', true, NOW), /attached/);
  assert.throws(() => b.withdraw(id, 'lead', NOW), /only the person/);
});
test('a deleted account leaves the records without the name; a backup comes back whole', () => {
  const b = ready(); put(b, {});
  const c = new BookStore(sql()); assert.equal(c.restore(b.dump()), true); assert.equal(c.restore(b.dump()), false);
  assert.deepEqual(c.months('2026-12'), b.months('2026-12'));
  b.removeUser('helper');
  assert.ok(!Object.values(b.dump()).flat().some((r) => Object.values(r).some((v) => v === 'helper' || v === 'Yusuf')));
  assert.equal(last(b).funds.general.out.power, 50000);
});
test('declined opening balances can be entered again', () => {
  const b = start(); for (const e of b.view('', NOW).waiting) b.decline(e.id, 'wrong amount', 'lead2', 'S', NOW);
  b.reopen({ opening: { general: { cash: '700' } } }, 'lead', 'I', NOW);
  assert.equal(b.view('', NOW).waiting[0].amount, 70000);
  assert.throws(() => b.reopen({ opening: {} }, 'lead', 'I', NOW), /already entered/);
});
