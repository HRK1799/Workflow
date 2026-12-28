// A masjid's accounts, kept in the masjid's own object (never in one shared table), so one masjid's money can never mix
// with another's. The rules are enforced here:
//  - someone of the team enters, and a lead who is not the one who entered approves; only approved entries count;
//  - nothing is deleted or edited: a wrong entry is cancelled by a correction, approved the same way, and both stay;
//  - collections in cash are counted by two named people, and an expense over the masjid's limit needs a photo of the bill;
//  - zakat is a fund of its own and cannot be overspent; money never moves from one fund to another;
//  - a month is closed once its cash and bank balances match what was counted, and nothing in it changes after that.
// The public sees totals by type only: never an entry, a note, a name or a bill.
const text = (v, n) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, n);
const line = (v, n) => text(v, n * 2).replace(/\s+/g, ' ').slice(0, n);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const DAY = 86400000;
const istDate = (now) => new Date(now + 5.5 * 3600000).toISOString().slice(0, 10);

export const FUNDS = ['general', 'building', 'zakat'];
export const IN = ['friday', 'box', 'donation', 'rentIn', 'zakat', 'difference', 'otherIn'];
export const OUT = ['salaries', 'power', 'repairs', 'supplies', 'building', 'classes', 'help', 'rentOut', 'bankFees', 'difference', 'otherOut'];
export const COUNTED = ['friday', 'box']; // cash that two people count together
export const BOOK_LIMITS = { bills: 3, billsADay: 60, entriesADay: 200, amount: 1e10, billLimit: 200000, back: 24 }; // money in paise

/** Rupees as typed ("1,250.50") to paise. */
export function paise(v, { zero = false } = {}) {
  const t = String(v ?? '').replace(/[,\s₹]/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) throw fail('enter the amount in rupees');
  const [r, p = ''] = t.split('.');
  const n = Number(r) * 100 + Number(p.padEnd(2, '0'));
  if ((!n && !zero) || n > BOOK_LIMITS.amount) throw fail('enter the amount in rupees');
  return n;
}
export const isMonth = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m));
export const nextMonth = (m) => { const [y, n] = m.split('-').map(Number); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`; };
function day(v, today) {
  const d = String(v ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) throw fail('choose the date');
  if (d > today) throw fail('the date cannot be after today');
  return d;
}
/** A new entry as sent by the desk. `files`: whether photos can be kept on this server. */
export function cleanEntry(b, { now, billLimit, files }) {
  const kind = ['in', 'out', 'move'].includes(b.kind) ? b.kind : null;
  if (!kind) throw fail('choose money in or money out');
  const amount = paise(b.amount), date = day(b.date, istDate(now)), how = b.how === 'bank' ? 'bank' : b.how === 'cash' ? 'cash' : null;
  if (!how) throw fail('choose cash or bank');
  let fund = FUNDS.includes(b.fund) ? b.fund : 'general';
  const cat = kind === 'move' ? 'move' : String(b.cat ?? '');
  if (kind !== 'move' && !(kind === 'in' ? IN : OUT).includes(cat)) throw fail('choose what it was for');
  if (kind === 'in' && cat === 'zakat') fund = 'zakat';
  else if (kind === 'in' && fund === 'zakat' && cat !== 'difference') throw fail('only zakat goes into the zakat fund');
  if (fund === 'zakat' && cat === 'building') throw fail('zakat is kept apart from building work');
  const note = text(b.note, 300);
  if (['difference', 'otherIn', 'otherOut'].includes(cat) && note.length < 3) throw fail('write a few words about what this was');
  const counted = (Array.isArray(b.counted) ? b.counted : []).slice(0, 2).map((x) => line(x, 60)).filter(Boolean);
  if (kind === 'in' && how === 'cash' && COUNTED.includes(cat)) {
    if (counted.length < 2 || counted[0].toLowerCase() === counted[1].toLowerCase()) throw fail('write the names of the two people who counted the cash');
  } else counted.length = 0;
  const bills = [...new Set((Array.isArray(b.bills) ? b.bills : []).map(String))].slice(0, BOOK_LIMITS.bills);
  if (kind === 'out' && files && amount > billLimit && cat !== 'difference' && !bills.length) throw fail('add a photo of the bill for this amount');
  return { kind, cat, fund, how, amount, date, note, counted, bills, ref: /^[a-z0-9-]{8,40}$/i.test(b.ref ?? '') ? b.ref : null };
}

export const BOOK_SQL = [
  'CREATE TABLE IF NOT EXISTS setting (k TEXT PRIMARY KEY, v TEXT)',
  `CREATE TABLE IF NOT EXISTS entry (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, cat TEXT, fund TEXT, how TEXT, amount INTEGER, date TEXT, note TEXT,
    counted TEXT, uid TEXT, at INTEGER, status TEXT, by TEXT, decided INTEGER, reason TEXT, cancels INTEGER, ref TEXT UNIQUE)`,
  'CREATE INDEX IF NOT EXISTS entry_date ON entry (status, date)',
  'CREATE TABLE IF NOT EXISTS bill (key TEXT PRIMARY KEY, entry INTEGER, uid TEXT, name TEXT, type TEXT, kind TEXT, at INTEGER)',
  'CREATE TABLE IF NOT EXISTS closed (month TEXT PRIMARY KEY, cash INTEGER, bank INTEGER, uid TEXT, at INTEGER)',
  'CREATE TABLE IF NOT EXISTS person (uid TEXT PRIMARY KEY, name TEXT)', // who entered and approved, by name
];
const TABLES = ['setting', 'entry', 'bill', 'closed', 'person'];

export class BookStore {
  constructor(sql) { this.sql = sql; for (const s of BOOK_SQL) sql.exec(s); }
  all(q, ...args) { return [...this.sql.exec(q, ...args)]; }
  one(q, ...args) { return this.all(q, ...args)[0] ?? null; }
  get(k, d = null) { return parse(this.one('SELECT v FROM setting WHERE k = ?', k)?.v, d); }
  set(k, v) { this.sql.exec('INSERT OR REPLACE INTO setting (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }
  knows(uid, name) { this.sql.exec('INSERT OR REPLACE INTO person (uid, name) VALUES (?, ?)', uid, line(name, 60)); }
  settings() { return { start: this.get('start'), billLimit: this.get('billLimit', BOOK_LIMITS.billLimit), public: this.get('public', true) }; }
  started() { const s = this.settings(); if (!s.start) throw fail('set up the accounts first', 409); return s; }
  lastClosed() { return this.one('SELECT MAX(month) AS m FROM closed')?.m ?? ''; }

  // ---- Starting ----
  /** Starts the accounts from a month, with what the masjid had on its first day (approved like any other entry). */
  setup(b, uid, name, now) {
    if (this.get('start')) throw fail('the accounts are already set up', 409);
    const month = istDate(now).slice(0, 7), start = String(b.start ?? '');
    let first = month; for (let i = 0; i < 12; i += 1) first = first.endsWith('-01') ? `${Number(first.slice(0, 4)) - 1}-12` : `${first.slice(0, 5)}${String(Number(first.slice(5)) - 1).padStart(2, '0')}`;
    if (!isMonth(start) || start > month || start < first) throw fail('choose a start month in the last year');
    const limit = paise(b.billLimit ?? BOOK_LIMITS.billLimit / 100, { zero: true });
    this.knows(uid, name);
    this.set('start', start); this.set('billLimit', limit); this.set('public', b.public !== false);
    this.openings(b.opening, uid, start, now);
  }
  openings(opening, uid, start, now) {
    for (const fund of FUNDS) for (const how of ['cash', 'bank']) {
      const v = opening?.[fund]?.[how];
      const amount = v == null || v === '' ? 0 : paise(v, { zero: true });
      if (amount) this.add({ kind: 'open', cat: 'opening', fund, how, amount, date: `${start}-01`, note: '', counted: [], cancels: null, ref: null }, uid, now);
    }
  }
  /** Opening balances again, when none was approved or waits (e.g. they were declined as wrong). */
  reopen(b, uid, name, now) {
    const { start } = this.started();
    if (this.one("SELECT 1 AS x FROM entry WHERE kind = 'open' AND status IN ('waiting', 'approved')")) throw fail('the opening balance is already entered; correct it instead', 409);
    if (this.lastClosed()) throw fail('the first month is closed', 409);
    this.knows(uid, name); this.openings(b.opening, uid, start, now);
  }
  change(b) {
    this.started();
    if (b.billLimit !== undefined) this.set('billLimit', paise(b.billLimit, { zero: true }));
    if (b.public !== undefined) this.set('public', Boolean(b.public));
    return this.settings();
  }

  // ---- Entries ----
  addBill(f) {
    if (this.one('SELECT COUNT(*) AS n FROM bill WHERE at > ?', f.at - DAY).n >= BOOK_LIMITS.billsADay) throw fail('too many files today; try again tomorrow', 429);
    this.sql.exec('INSERT INTO bill (key, entry, uid, name, type, kind, at) VALUES (?, NULL, ?, ?, ?, ?, ?)', f.key, f.uid, f.name, f.type, f.kind, f.at);
  }
  add(e, uid, now) {
    this.sql.exec(`INSERT INTO entry (kind, cat, fund, how, amount, date, note, counted, uid, at, status, by, decided, reason, cancels, ref)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting', NULL, NULL, NULL, ?, ?)`, e.kind, e.cat, e.fund, e.how, e.amount, e.date, e.note, JSON.stringify(e.counted), uid, now, e.cancels, e.ref);
    return this.one('SELECT MAX(id) AS id FROM entry').id;
  }
  enter(b, uid, name, files, now) {
    const s = this.started();
    const e = cleanEntry(b, { now, billLimit: s.billLimit, files });
    const again = e.ref && this.one('SELECT id, uid FROM entry WHERE ref = ?', e.ref); // the phone sent it twice
    if (again) { if (again.uid !== uid) throw fail('please try again'); return again.id; }
    if (e.date.slice(0, 7) < s.start) throw fail('this date is before the accounts start');
    if (e.date.slice(0, 7) <= this.lastClosed()) throw fail('that month is closed; use a date after it', 409);
    if (this.one('SELECT COUNT(*) AS n FROM entry WHERE at > ?', now - DAY).n >= BOOK_LIMITS.entriesADay) throw fail('too many entries today; try again tomorrow', 429);
    for (const key of e.bills) { const f = this.one('SELECT * FROM bill WHERE key = ?', key); if (!f || f.entry || f.uid !== uid) throw fail('a file could not be attached; add it again'); }
    this.knows(uid, name);
    const id = this.add({ ...e, cancels: null }, uid, now);
    for (const key of e.bills) this.sql.exec('UPDATE bill SET entry = ? WHERE key = ?', id, key);
    return id;
  }
  /** Asks to cancel an approved entry: the same amount the other way, in its own month if that is still open. */
  correct(id, reason, uid, name, now) {
    const e = this.entry(id);
    if (e.status !== 'approved') throw fail('only an approved entry needs a correction', 409);
    if (e.cancels) throw fail('a correction cannot be corrected; make a new entry', 409);
    if (this.one("SELECT 1 AS x FROM entry WHERE cancels = ? AND status IN ('waiting', 'approved')", id)) throw fail('this entry is already being corrected', 409);
    const why = text(reason, 300);
    if (why.length < 3) throw fail('write what was wrong');
    this.knows(uid, name);
    return this.add({ kind: e.kind, cat: e.cat, fund: e.fund, how: e.how, amount: -e.amount, date: e.date.slice(0, 7) > this.lastClosed() ? e.date : istDate(now), note: why, counted: [], cancels: id, ref: null }, uid, now);
  }
  entry(id) { const e = this.one('SELECT * FROM entry WHERE id = ?', Number(id) || 0); if (!e) throw fail('no such entry', 404); return e; }
  waiting(id) { const e = this.entry(id); if (e.status !== 'waiting') throw fail('someone has already dealt with this entry', 409); return e; }
  end(id, status, by, reason, now) { this.sql.exec('UPDATE entry SET status = ?, by = ?, decided = ?, reason = ? WHERE id = ?', status, by, now, reason, id); }
  approve(id, uid, name, now) {
    const e = this.waiting(id);
    if (e.uid === uid) throw fail('someone else has to approve what you entered', 403);
    if (e.date.slice(0, 7) <= this.lastClosed()) throw fail('that month is closed; decline this and enter it again with a later date', 409);
    const change = e.kind === 'out' ? -e.amount : e.kind === 'move' ? 0 : e.amount;
    if (e.fund === 'zakat' && change < 0 && this.balance('zakat') + change < 0) throw fail('the zakat fund does not have this much', 409);
    this.knows(uid, name); this.end(id, 'approved', uid, null, now);
  }
  decline(id, reason, uid, name, now) {
    const e = this.waiting(id);
    if (e.uid === uid) throw fail('someone else has to approve what you entered', 403);
    const why = text(reason, 300);
    if (why.length < 3) throw fail('write why, so it can be put right');
    this.knows(uid, name); this.end(id, 'declined', uid, why, now);
  }
  withdraw(id, uid, now) {
    if (this.waiting(id).uid !== uid) throw fail('only the person who entered it can take it back', 403);
    this.end(id, 'withdrawn', uid, null, now);
  }

  // ---- Totals (approved entries only) ----
  balance(fund) { return this.one("SELECT SUM(CASE kind WHEN 'out' THEN -amount WHEN 'move' THEN 0 ELSE amount END) AS n FROM entry WHERE status = 'approved' AND fund = ?", fund)?.n ?? 0; }
  /** Every month from the start to `upto`: [{ month, closed, fixes, cash, bank, funds: { general: { start, in, out, end } … } }]. */
  months(upto) {
    const { start } = this.settings();
    if (!start) return [];
    const rows = this.all(`SELECT substr(date, 1, 7) AS month, fund, kind, cat, how, SUM(amount) AS n, SUM(CASE WHEN cancels IS NULL THEN 0 ELSE 1 END) AS fixes
      FROM entry WHERE status = 'approved' GROUP BY 1, 2, 3, 4, 5`);
    const closed = new Set(this.all('SELECT month FROM closed').map((r) => r.month));
    const by = new Map(); for (const r of rows) { if (!by.has(r.month)) by.set(r.month, []); by.get(r.month).push(r); }
    const has = Object.fromEntries(FUNDS.map((f) => [f, 0])), at = { cash: 0, bank: 0 }, out = [];
    for (let m = start; m <= upto; m = nextMonth(m)) {
      const funds = {}; let fixes = 0;
      for (const f of FUNDS) funds[f] = { start: has[f], in: {}, out: {}, end: 0 };
      for (const r of by.get(m) ?? []) {
        const f = funds[r.fund]; fixes += r.fixes;
        if (r.kind === 'move') { at[r.how] -= r.n; at[r.how === 'cash' ? 'bank' : 'cash'] += r.n; continue; }
        const sign = r.kind === 'out' ? -1 : 1;
        at[r.how] += sign * r.n; has[r.fund] += sign * r.n;
        if (r.kind === 'open' && m === start) f.start += r.n;
        else { const side = r.kind === 'out' ? f.out : f.in; side[r.cat] = (side[r.cat] ?? 0) + r.n; }
      }
      for (const f of FUNDS) {
        funds[f].end = has[f];
        for (const side of ['in', 'out']) for (const k of Object.keys(funds[f][side])) if (!funds[f][side][k]) delete funds[f][side][k];
      }
      out.push({ month: m, closed: closed.has(m), fixes, cash: at.cash, bank: at.bank, funds });
    }
    return out;
  }
  /** Totals by type for the public: { months } newest first, or null (not started, nothing approved, or not shown). */
  open(now) {
    if (!this.get('start') || !this.get('public', true) || !this.one("SELECT 1 AS x FROM entry WHERE status = 'approved'")) return null;
    const list = this.months(istDate(now).slice(0, 7)).slice(-BOOK_LIMITS.back).reverse().map(({ cash, bank, ...m }) => {
      const funds = Object.fromEntries(Object.entries(m.funds).filter(([k, f]) => k === 'general' || f.start || f.end || Object.keys(f.in).length || Object.keys(f.out).length));
      return { ...m, funds };
    });
    return { months: list, updated: this.one("SELECT MAX(decided) AS n FROM entry WHERE status = 'approved'").n };
  }

  // ---- Closing a month ----
  /** The month to close next: the first open one, once it is over. */
  closable(now) { const { start } = this.settings(); if (!start) return null; const last = this.lastClosed(); const m = last ? nextMonth(last) : start; return m < istDate(now).slice(0, 7) ? m : null; }
  close(b, uid, name, now) {
    this.started();
    const month = this.closable(now);
    if (!month || b.month !== month) throw fail('close the months in order, after each one ends', 409);
    if (this.one("SELECT 1 AS x FROM entry WHERE status = 'waiting' AND substr(date, 1, 7) <= ?", month)) throw fail('some entries of this month still wait for approval', 409);
    const cash = paise(b.cash, { zero: true }), bank = paise(b.bank, { zero: true });
    const m = this.months(month).at(-1);
    if (m.cash !== cash) throw fail('the cash does not match the accounts; find the difference or enter it as a cash difference', 409);
    if (m.bank !== bank) throw fail('the bank balance does not match the accounts; find the missing entry', 409);
    this.knows(uid, name);
    this.sql.exec('INSERT INTO closed (month, cash, bank, uid, at) VALUES (?, ?, ?, ?, ?)', month, cash, bank, uid, now);
  }

  // ---- The team's view ----
  rows(where, ...args) {
    const names = Object.fromEntries(this.all('SELECT uid, name FROM person').map((p) => [p.uid, p.name]));
    const fixed = Object.fromEntries(this.all("SELECT cancels, id, status FROM entry WHERE cancels IS NOT NULL AND status IN ('waiting', 'approved')").map((r) => [r.cancels, r]));
    return this.all(`SELECT * FROM entry WHERE ${where}`, ...args).map((e) => ({ id: e.id, kind: e.kind, cat: e.cat, fund: e.fund, how: e.how, amount: e.amount, date: e.date, note: e.note,
      counted: parse(e.counted, []), uid: e.uid, name: names[e.uid] ?? '', at: e.at, status: e.status, byName: e.by ? names[e.by] ?? '' : '', decided: e.decided, reason: e.reason, cancels: e.cancels,
      fixedBy: fixed[e.id]?.id ?? null, fixing: fixed[e.id]?.status === 'waiting', bills: this.all('SELECT key, name, type, kind FROM bill WHERE entry = ?', e.id) }));
  }
  view(month, now) {
    const s = this.settings(), today = istDate(now);
    if (!s.start) return { settings: s, today };
    const months = this.months(today.slice(0, 7));
    const show = months.some((m) => m.month === month) ? month : today.slice(0, 7);
    return { settings: s, today, month: show, months: months.reverse(), waiting: this.rows("status = 'waiting' ORDER BY date, id"),
      entries: this.rows("status <> 'waiting' AND substr(date, 1, 7) = ? ORDER BY date DESC, id DESC", show), closable: this.closable(now), firstOpen: this.lastClosed() ? nextMonth(this.lastClosed()) : s.start,
      openings: Boolean(this.one("SELECT 1 AS x FROM entry WHERE kind = 'open' AND status IN ('waiting', 'approved')")) };
  }
  range(from, to) { this.started(); return this.rows("status = 'approved' AND date BETWEEN ? AND ? ORDER BY date, id", from, to); }

  // ---- Accounts and backups ----
  /** Someone's account is deleted: the entries stay (they are the masjid's records), without the person's name. */
  removeUser(uid) {
    const keys = this.all('SELECT key FROM bill WHERE uid = ? AND entry IS NULL', uid).map((r) => r.key);
    this.sql.exec('DELETE FROM bill WHERE uid = ? AND entry IS NULL', uid);
    this.sql.exec('DELETE FROM person WHERE uid = ?', uid);
    this.sql.exec("UPDATE entry SET uid = '' WHERE uid = ?", uid); this.sql.exec("UPDATE entry SET by = '' WHERE by = ?", uid);
    this.sql.exec("UPDATE bill SET uid = '' WHERE uid = ?", uid); this.sql.exec("UPDATE closed SET uid = '' WHERE uid = ?", uid);
    return keys;
  }
  exportUser(uid) { return this.all('SELECT id, kind, cat, amount, date, note, status, at FROM entry WHERE uid = ?', uid); }
  dump() { return Object.fromEntries(TABLES.map((t) => [t, this.all(`SELECT * FROM ${t}`)])); }
  /** Puts a backup back only where the accounts are gone altogether: half of each would not add up. */
  restore(d) {
    if (this.get('start') || !d?.setting?.length) return false;
    for (const t of TABLES) for (const row of d[t] ?? []) {
      const cols = Object.keys(row).filter((c) => /^[a-z_]+$/.test(c));
      if (cols.length) this.sql.exec(`INSERT OR IGNORE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => row[c] ?? null));
    }
    return true;
  }
}

/** The book of one masjid, with its errors thrown as errors. */
export function bookClient(env, id) {
  const stub = env.MASJID.get(env.MASJID.idFromName(id));
  return new Proxy({}, { get: (_, name) => async (...args) => {
    const r = await stub.book(String(name), args);
    if (r && 'err' in r) throw fail(r.err, r.status ?? 400);
    return r?.ok;
  } });
}
/** What the object may be asked for by name. */
export const BOOK_CALLS = ['settings', 'setup', 'reopen', 'change', 'addBill', 'enter', 'correct', 'approve', 'decline', 'withdraw', 'open', 'close', 'view', 'range', 'removeUser', 'exportUser', 'dump', 'restore'];
