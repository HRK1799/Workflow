// The masjid network: committees register their masjid, the admin checks and verifies it, the committee and muezzin
// keep the jamaat times current, and people follow it for changed times. The directory (masjids, their people,
// invites, reports) is one Durable Object with SQLite, so near-by search is one query; each masjid also has an object
// of its own, which holds its followers' push subscriptions and sends them its notices in batches.
// Public: a verified masjid's name, place, facilities and times. Never public: who applied, the committee's phone
// numbers, the proof, the followers or how many there are.
import { signToken } from './tokens.js';
import { accessOf, deskClient, fileKind } from './qa.js';
import { sendPush } from './webpush.js';
import { bookClient } from './book.js';

const text = (v, n) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, n);
const line = (v, n) => text(v, n * 2).replace(/\s+/g, ' ').slice(0, n);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const rid = (n = 12) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(36).padStart(2, '0')).join('');
const DAY = 86400000;

export const LANGS = ['en', 'hi', 'ur'];
export const DAILY = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const FACILITIES = ['women', 'wudu', 'toilets', 'parking', 'wheelchair', 'classes', 'funeral'];
export const MANAGED = ['trust', 'waqf', 'committee', 'other'];
export const CHECKS = ['called', 'board', 'people'];
export const ROLES = ['lead', 'helper'];
export const LIMITS = { pending: 3, invites: 20, inviteDays: 7, uploads: 10, reports: 5, files: 3, fileBytes: 10 * 1024 * 1024, followers: 20000, members: 30, aheadDays: 120 };
/** India only for now: every time is India time (IST, UTC+5:30), with no daylight saving. */
export const INDIA = { s: 6, n: 37.5, w: 68, e: 97.6 };
export const istDate = (now) => new Date(now + 5.5 * 3600000).toISOString().slice(0, 10);

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
/** The hours a jamaat can be in, to catch 6:15 PM typed for Fajr. */
const WINDOWS = { fajr: ['03:00', '08:00'], dhuhr: ['11:30', '15:30'], asr: ['14:30', '19:00'], maghrib: ['16:30', '20:30'], isha: ['18:00', '23:30'], jumuah: ['11:30', '15:30'] };
const NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha', jumuah: 'Jumuah' };

/**
 * The jamaat times: { fajr: '06:15', dhuhr, asr, isha, maghrib: '18:10' or { after: minutes after sunset },
 * jumuah: up to three times (none: no Jumuah here) }. Throws a message naming the prayer that is wrong.
 */
export function cleanTimes(b) {
  const one = (k, v) => {
    const t = String(v ?? '');
    if (!HHMM.test(t)) throw fail(`enter the time for ${NAMES[k]}`);
    if (t < WINDOWS[k][0] || t > WINDOWS[k][1]) throw fail(`check the time for ${NAMES[k]}: AM or PM may be wrong`);
    return t;
  };
  const out = {};
  for (const k of DAILY) {
    const v = b?.[k];
    if (k === 'maghrib' && v && typeof v === 'object') {
      const after = Math.round(Number(v.after));
      if (!(after >= 0 && after <= 30)) throw fail('Maghrib can be 0 to 30 minutes after sunset');
      out[k] = { after };
    } else out[k] = one(k, v);
  }
  if (!(out.dhuhr < out.asr)) throw fail('Asr should be after Dhuhr');
  if (typeof out.maghrib === 'string' && !(out.asr < out.maghrib && out.maghrib < out.isha)) throw fail('check the order of Asr, Maghrib and Isha');
  out.jumuah = [...new Set((Array.isArray(b?.jumuah) ? b.jumuah : []).filter(Boolean).slice(0, 3).map((t) => one('jumuah', t)))].sort();
  return out;
}
/** The day a planned change starts: after today and within LIMITS.aheadDays. */
export function cleanFrom(from, now) {
  const f = String(from ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(Date.parse(f)) || new Date(f).toISOString().slice(0, 10) !== f) throw fail('choose the date the new times start');
  if (f <= istDate(now)) throw fail('the new times must start after today');
  if (f > istDate(now + LIMITS.aheadDays * DAY)) throw fail('choose a date in the next 4 months');
  return f;
}

function phone(v) {
  const p = line(v, 24);
  if (!/^\+?[0-9][0-9 ()-]{6,22}$/.test(p)) throw fail('enter a phone number for both committee members');
  return p;
}
const facilities = (v) => FACILITIES.filter((f) => Array.isArray(v) && v.includes(f));
/** What a lead may change later without the admin: not the name or the place, which were verified. */
export const cleanDetails = (b) => ({ address: line(b.address, 160), facilities: facilities(b.facilities), about: text(b.about, 400) });

/** A new masjid from the registration form. */
export function cleanRegistration(b) {
  const name = line(b.name, 100);
  if (name.length < 3) throw fail('enter the name of the masjid');
  const lat = Number(b.lat ?? NaN), lng = Number(b.lng ?? NaN);
  if (b.lat === null || b.lng === null || b.lat === '' || b.lng === '' || !Number.isFinite(lat) || !Number.isFinite(lng)) throw fail('add the place of the masjid');
  if (lat < INDIA.s || lat > INDIA.n || lng < INDIA.w || lng > INDIA.e) throw fail('only masjids in India can be registered for now');
  const city = line(b.city, 60);
  if (!city) throw fail('enter the city, town or village');
  const pin = line(b.pin, 6);
  if (!/^[1-9]\d{5}$/.test(pin)) throw fail('enter the 6-digit PIN code');
  const people = (Array.isArray(b.people) ? b.people : []).slice(0, 2).map((p) => ({ name: line(p?.name, 60), post: line(p?.post, 40), phone: phone(p?.phone) }));
  if (people.length < 2 || people.some((p) => !p.name)) throw fail('enter two committee members');
  if (people[0].phone.replace(/\D/g, '').slice(-10) === people[1].phone.replace(/\D/g, '').slice(-10)) throw fail('the two committee members need different phone numbers');
  if (!b.agree) throw fail('confirm that the committee has agreed');
  return {
    name, city, pin, lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, ...cleanDetails(b),
    managed: MANAGED.includes(b.managed) ? b.managed : 'other', people, times: cleanTimes(b.times),
    proof: (Array.isArray(b.proof) ? b.proof : []).map(String).slice(0, LIMITS.files),
  };
}
/** The area asked for by the finder ("s,w,n,e"), at most 1.5 degrees across. */
export function cleanArea(v) {
  const p = String(v ?? '').split(',').map(Number);
  if (p.length !== 4 || !p.every(Number.isFinite)) throw fail('an area is needed');
  const [s, w, n, e] = p;
  if (!(s < n && w < e && n - s <= 1.5 && e - w <= 2.1)) throw fail('the area is too large');
  return { s, w, n, e };
}

const metres = (a, b) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
};

// ---- The notice about changed times, in each follower's language ----
const WORDS = {
  en: { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha', jumuah: 'Jumuah', am: 'AM', pm: 'PM', sunset: (n) => `${n} min after sunset`, none: 'no Jumuah', from: (d) => `From ${d}: `, title: (n) => `${n}: jamaat times changed`, locale: 'en-IN' },
  hi: { fajr: 'फ़ज्र', dhuhr: 'ज़ुहर', asr: 'अस्र', maghrib: 'मग़रिब', isha: 'इशा', jumuah: 'जुमा', am: 'AM', pm: 'PM', sunset: (n) => `सूर्यास्त के ${n} मिनट बाद`, none: 'जुमा नहीं', from: (d) => `${d} से: `, title: (n) => `${n}: जमाअत का समय बदला`, locale: 'hi-IN' },
  ur: { fajr: 'فجر', dhuhr: 'ظہر', asr: 'عصر', maghrib: 'مغرب', isha: 'عشاء', jumuah: 'جمعہ', am: 'AM', pm: 'PM', sunset: (n) => `غروب کے ${n} منٹ بعد`, none: 'جمعہ نہیں', from: (d) => `${d} سے: `, title: (n) => `${n}: جماعت کے اوقات تبدیل`, locale: 'ur-IN' },
};
const clock = (t, w) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? w.am : w.pm}`; };
export const changedKeys = (a, b) => [...DAILY, 'jumuah'].filter((k) => JSON.stringify(a?.[k] ?? null) !== JSON.stringify(b?.[k] ?? null));
/** { title, body } in a language, or null when nothing changed. */
export function timesNotice(name, was, now, { from = '', lang = 'en' } = {}) {
  const w = WORDS[lang] ?? WORDS.en;
  const keys = changedKeys(was, now);
  if (!keys.length) return null;
  const show = (v) => (Array.isArray(v) ? v.map((t) => clock(t, w)).join(', ') : typeof v === 'object' ? w.sunset(v.after) : clock(v, w));
  const day = from ? w.from(new Date(`${from}T00:00:00Z`).toLocaleDateString(w.locale, { day: 'numeric', month: 'long', timeZone: 'UTC' })) : '';
  return { title: w.title(name).slice(0, 80), body: (day + keys.map((k) => (k === 'jumuah' && !now[k].length ? w.none : `${w[k]} ${show(now[k])}`)).join(', ')).slice(0, 200) };
}

// =====================================================================================================================
// The directory: every masjid, its people, invites and reports.
// =====================================================================================================================
export const DIRECTORY_SQL = [
  `CREATE TABLE IF NOT EXISTS masjid (id TEXT PRIMARY KEY, status TEXT, name TEXT, city TEXT, pin TEXT, lat REAL, lng REAL, data TEXT,
    times TEXT, next TEXT, confirmed INTEGER, confirmed_role TEXT, applicant TEXT, created INTEGER, verified INTEGER, review TEXT)`,
  'CREATE INDEX IF NOT EXISTS masjid_place ON masjid (status, lat, lng)',
  'CREATE TABLE IF NOT EXISTS member (mid TEXT, uid TEXT, role TEXT, name TEXT, at INTEGER, PRIMARY KEY (mid, uid))',
  'CREATE INDEX IF NOT EXISTS member_uid ON member (uid)',
  'CREATE TABLE IF NOT EXISTS invite (hash TEXT PRIMARY KEY, mid TEXT, role TEXT, name TEXT, by TEXT, exp INTEGER)',
  'CREATE TABLE IF NOT EXISTS report (id TEXT PRIMARY KEY, mid TEXT, uid TEXT, about TEXT, text TEXT, at INTEGER, done INTEGER DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS file (key TEXT PRIMARY KEY, uid TEXT, mid TEXT, name TEXT, type TEXT, kind TEXT, at INTEGER)',
  // What changed on a masjid and who changed it, for its leads and the admin.
  'CREATE TABLE IF NOT EXISTS keeper (mid TEXT, uid TEXT, PRIMARY KEY (mid, uid))', // who has written in which masjid's accounts
  'CREATE TABLE IF NOT EXISTS log (id TEXT PRIMARY KEY, mid TEXT, uid TEXT, what TEXT, at INTEGER)',
];
const TABLES = ['masjid', 'member', 'invite', 'report', 'file', 'log', 'keeper'];
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const mRow = (r) => r && ({ id: r.id, status: r.status, name: r.name, city: r.city, pin: r.pin, lat: r.lat, lng: r.lng, ...parse(r.data, {}),
  times: parse(r.times, null), next: parse(r.next, null), confirmedAt: r.confirmed, confirmedRole: r.confirmed_role, applicant: r.applicant,
  created: r.created, verifiedAt: r.verified, review: parse(r.review, null) });
/** What anyone may see of a verified masjid. */
export const publicMasjid = (m) => ({ id: m.id, name: m.name, city: m.city, pin: m.pin, lat: m.lat, lng: m.lng, address: m.address, about: m.about,
  facilities: m.facilities ?? [], times: m.times, next: m.next, confirmedAt: m.confirmedAt, confirmedRole: m.confirmedRole, verifiedAt: m.verifiedAt });

export class DirectoryStore {
  constructor(sql) { this.sql = sql; for (const s of DIRECTORY_SQL) sql.exec(s); }
  all(q, ...args) { return [...this.sql.exec(q, ...args)]; }
  one(q, ...args) { return this.all(q, ...args)[0] ?? null; }
  note(mid, uid, what, now) { this.sql.exec('INSERT INTO log (id, mid, uid, what, at) VALUES (?, ?, ?, ?, ?)', rid(8), mid, uid, what, now); }

  // ---- Registering and verifying ----
  addFile(f) {
    if (this.one('SELECT COUNT(*) AS n FROM file WHERE uid = ? AND at > ?', f.uid, f.at - DAY).n >= LIMITS.uploads) throw fail('too many files today; try again tomorrow', 429);
    this.sql.exec('INSERT INTO file (key, uid, mid, name, type, kind, at) VALUES (?, ?, NULL, ?, ?, ?, ?)', f.key, f.uid, f.name, f.type, f.kind, f.at);
  }
  files(mid) { return this.all('SELECT key, name, type, kind FROM file WHERE mid = ?', mid); }
  register(uid, reg, person, now) {
    if (this.one('SELECT COUNT(*) AS n FROM masjid WHERE applicant = ? AND status = \'pending\'', uid).n >= LIMITS.pending) throw fail('you have 3 masjids waiting to be checked; please wait for those first', 429);
    const d = 0.002;
    const near = this.all('SELECT id, lat, lng FROM masjid WHERE status IN (\'pending\', \'verified\', \'suspended\') AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?', reg.lat - d, reg.lat + d, reg.lng - d, reg.lng + d);
    if (near.some((m) => metres(m, reg) < 60)) throw fail('a masjid at this place is already registered; ask its committee for an invite', 409);
    const { name, city, pin, lat, lng, times, proof, ...data } = reg;
    const id = `m${rid(5).slice(0, 9)}`;
    for (const key of proof) {
      const f = this.one('SELECT * FROM file WHERE key = ?', key);
      if (!f || f.uid !== uid || f.mid) throw fail('a file could not be attached; add it again');
    }
    for (const key of proof) this.sql.exec('UPDATE file SET mid = ? WHERE key = ?', id, key);
    this.sql.exec(`INSERT INTO masjid (id, status, name, city, pin, lat, lng, data, times, next, confirmed, confirmed_role, applicant, created, verified, review)
      VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'lead', ?, ?, NULL, NULL)`, id, name, city, pin, lat, lng, JSON.stringify(data), JSON.stringify(times), now, uid, now);
    this.sql.exec('INSERT INTO member (mid, uid, role, name, at) VALUES (?, ?, \'lead\', ?, ?)', id, uid, person || '', now);
    this.note(id, uid, 'registered', now);
    return this.masjid(id);
  }
  masjid(id) { return mRow(this.one('SELECT * FROM masjid WHERE id = ?', id)); }
  /** The admin's decision: 'verified' needs every check; 'rejected' and 'suspended' need a reason (shown to the leads). */
  decide(id, status, { checks = {}, notes = '', reason = '' }, uid, now) {
    const m = this.masjid(id);
    if (!m) throw fail('no such masjid', 404);
    if (!['verified', 'rejected', 'suspended'].includes(status)) throw fail('no such decision');
    if (status === 'verified' && !CHECKS.every((c) => checks[c] === true)) throw fail('do all three checks before verifying');
    if (status !== 'verified' && !text(reason, 300)) throw fail('write the reason, so the committee knows what to do');
    if (status === 'rejected' && m.status !== 'pending') throw fail('only a masjid waiting to be checked can be declined');
    if (status === 'suspended' && m.status !== 'verified') throw fail('only a verified masjid can be paused');
    const review = status === 'verified' ? { checks: CHECKS, notes: text(notes, 600), by: uid, at: now } : { ...m.review, reason: text(reason, 300), by: uid, at: now };
    this.sql.exec('UPDATE masjid SET status = ?, verified = ?, review = ? WHERE id = ?', status, status === 'verified' ? now : m.verifiedAt, JSON.stringify(review), id);
    this.note(id, uid, status, now);
    return this.masjid(id);
  }
  list(status) { return this.all('SELECT * FROM masjid WHERE status = ? ORDER BY created DESC LIMIT 300', status).map(mRow); }
  counts() {
    const n = Object.fromEntries(this.all('SELECT status, COUNT(*) AS n FROM masjid GROUP BY status').map((r) => [r.status, r.n]));
    return { pending: n.pending || 0, verified: n.verified || 0, suspended: n.suspended || 0, rejected: n.rejected || 0, reports: this.one('SELECT COUNT(*) AS n FROM report WHERE done = 0').n };
  }

  // ---- Finding ----
  near({ s, w, n, e }) { return this.all('SELECT * FROM masjid WHERE status = \'verified\' AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ? LIMIT 500', s, n, w, e).map(mRow).map(publicMasjid); }
  search(q) {
    const like = `%${line(q, 60).toLowerCase().replace(/[%_]/g, '')}%`;
    if (like.length < 4) return [];
    return this.all('SELECT * FROM masjid WHERE status = \'verified\' AND (lower(name) LIKE ? OR lower(city) LIKE ? OR pin LIKE ?) ORDER BY name LIMIT 30', like, like, like).map(mRow).map(publicMasjid);
  }

  // ---- The masjid's people ----
  role(id, uid) { return this.one('SELECT role FROM member WHERE mid = ? AND uid = ?', id, uid)?.role ?? null; }
  mine(uid) {
    return this.all('SELECT m.*, p.role AS my_role FROM masjid m JOIN member p ON p.mid = m.id WHERE p.uid = ? ORDER BY m.created DESC', uid)
      .map((r) => ({ ...publicMasjid(mRow(r)), status: r.status, role: r.my_role, reason: ['rejected', 'suspended'].includes(r.status) ? parse(r.review, {}).reason : undefined }));
  }
  team(id, now) {
    return {
      members: this.all('SELECT uid, role, name, at FROM member WHERE mid = ? ORDER BY at', id),
      invites: this.all('SELECT substr(hash, 1, 12) AS id, role, name, exp FROM invite WHERE mid = ? AND exp > ? ORDER BY exp', id, now),
      reports: this.all('SELECT id, about, text, at FROM report WHERE mid = ? AND done = 0 ORDER BY at DESC LIMIT 50', id),
      log: this.all('SELECT l.what, l.at, p.name FROM log l LEFT JOIN member p ON p.mid = l.mid AND p.uid = l.uid WHERE l.mid = ? ORDER BY l.at DESC LIMIT 20', id),
    };
  }
  invite(id, { hash, role, name, by }, now) {
    if (!ROLES.includes(role)) throw fail('choose what this person will do');
    this.sql.exec('DELETE FROM invite WHERE exp <= ?', now);
    if (this.one('SELECT COUNT(*) AS n FROM invite WHERE mid = ?', id).n >= LIMITS.invites) throw fail('too many open invites; cancel one first', 429);
    this.sql.exec('INSERT INTO invite (hash, mid, role, name, by, exp) VALUES (?, ?, ?, ?, ?, ?)', hash, id, role, line(name, 60), by, now + LIMITS.inviteDays * DAY);
    this.note(id, by, `invited ${role}`, now);
  }
  cancelInvite(id, short) { this.sql.exec('DELETE FROM invite WHERE mid = ? AND substr(hash, 1, 12) = ?', id, short); }
  /** Uses an invite once. */
  join(hash, uid, person, now) {
    const i = this.one('SELECT * FROM invite WHERE hash = ? AND exp > ?', hash, now);
    if (!i) throw fail('this invite has been used or has expired; ask for a new one', 410);
    const was = this.role(i.mid, uid);
    if (was === 'lead' || was === i.role) throw fail('you are already in this masjid\'s team', 409);
    if (this.one('SELECT COUNT(*) AS n FROM member WHERE mid = ?', i.mid).n >= LIMITS.members) throw fail('this masjid\'s team is full');
    this.sql.exec('DELETE FROM invite WHERE hash = ?', hash);
    this.sql.exec('INSERT OR REPLACE INTO member (mid, uid, role, name, at) VALUES (?, ?, ?, ?, ?)', i.mid, uid, i.role, line(person, 60) || i.name, now);
    this.note(i.mid, uid, `joined as ${i.role}`, now);
    return { id: i.mid, role: i.role };
  }
  /** Takes someone out of the team; a masjid always keeps a lead. */
  leave(id, who, by, now) {
    const role = this.role(id, who);
    if (!role) throw fail('this person is not in the team', 404);
    if (role === 'lead' && this.one('SELECT COUNT(*) AS n FROM member WHERE mid = ? AND role = \'lead\'', id).n < 2) throw fail('a masjid needs at least one lead; add another lead first', 409);
    this.note(id, by, `removed ${role}`, now);
    this.sql.exec('DELETE FROM member WHERE mid = ? AND uid = ?', id, who);
  }

  // ---- Times and details ----
  /** Moves a planned change whose day has come into the current times. */
  roll(m, now) { return m.next && m.next.from <= istDate(now) ? { times: m.next.times, next: null } : { times: m.times, next: m.next }; }
  /** Saves times: now, or as a planned change from a date. Returns { masjid, was } (the times to compare with). */
  setTimes(id, times, from, uid, role, now) {
    const m = this.masjid(id);
    const cur = this.roll(m, now);
    const next = from ? { from, times } : cur.next;
    this.sql.exec('UPDATE masjid SET times = ?, next = ?, confirmed = ?, confirmed_role = ? WHERE id = ?', JSON.stringify(from ? cur.times : times), next ? JSON.stringify(next) : null, now, role, id);
    this.note(id, uid, from ? `planned times from ${from}` : 'changed times', now);
    return { masjid: this.masjid(id), was: cur.times };
  }
  confirm(id, uid, role, now) {
    const cur = this.roll(this.masjid(id), now);
    this.sql.exec('UPDATE masjid SET times = ?, next = ?, confirmed = ?, confirmed_role = ? WHERE id = ?', JSON.stringify(cur.times), cur.next ? JSON.stringify(cur.next) : null, now, role, id);
    this.note(id, uid, 'confirmed times', now);
    return this.masjid(id);
  }
  dropNext(id, uid, now) {
    const cur = this.roll(this.masjid(id), now); // a change whose day has come is in use and stays
    this.sql.exec('UPDATE masjid SET times = ?, next = NULL WHERE id = ?', JSON.stringify(cur.times), id);
    this.note(id, uid, 'cancelled planned times', now);
    return this.masjid(id);
  }
  setDetails(id, d, uid, now) {
    const r = this.one('SELECT data FROM masjid WHERE id = ?', id);
    this.sql.exec('UPDATE masjid SET data = ? WHERE id = ?', JSON.stringify({ ...parse(r.data, {}), ...d }), id);
    this.note(id, uid, 'changed details', now);
    return this.masjid(id);
  }

  // ---- The accounts (book.js keeps them, in each masjid's own object) ----
  keeps(id, uid) { this.sql.exec('INSERT OR IGNORE INTO keeper (mid, uid) VALUES (?, ?)', id, uid); }
  wrote(id, uid, what, now) { this.note(id, uid, `accounts: ${what}`, now); }
  bookkeeper(uid) { return this.all('SELECT mid FROM keeper WHERE uid = ?', uid).map((r) => r.mid); }
  books() { return this.all('SELECT DISTINCT mid FROM keeper').map((r) => r.mid); }
  leads(id) { return this.one('SELECT COUNT(*) AS n FROM member WHERE mid = ? AND role = \'lead\'', id).n; }

  // ---- Reports of a mistake ----
  report(id, uid, b, now) {
    if (this.one('SELECT COUNT(*) AS n FROM report WHERE uid = ? AND at > ?', uid, now - DAY).n >= LIMITS.reports) throw fail('you have sent 5 reports today; thank you, please try again tomorrow', 429);
    const about = ['times', 'place', 'closed', 'other'].includes(b.about) ? b.about : 'other';
    this.sql.exec('INSERT INTO report (id, mid, uid, about, text, at, done) VALUES (?, ?, ?, ?, ?, ?, 0)', rid(8), id, uid, about, text(b.text, 300), now);
  }
  reports() { return this.all('SELECT r.id, r.mid, r.about, r.text, r.at, m.name FROM report r JOIN masjid m ON m.id = r.mid WHERE r.done = 0 ORDER BY r.at DESC LIMIT 100'); }
  reportDone(id, mid) { this.sql.exec('UPDATE report SET done = 1 WHERE id = ? AND mid = ?', id, mid); }

  // ---- Accounts and backups ----
  /**
   * An account is deleted: out of every team, and their reports and unused uploads go. A masjid stays, since it is the
   * community's; an application still waiting goes with its applicant. Returns the file keys to delete.
   */
  removeUser(uid) {
    const keys = this.all('SELECT key FROM file WHERE uid = ? AND mid IS NULL', uid).map((r) => r.key);
    for (const { id } of this.all('SELECT id FROM masjid WHERE applicant = ? AND status IN (\'pending\', \'rejected\')', uid)) {
      keys.push(...this.files(id).map((f) => f.key));
      for (const t of ['member', 'invite', 'report', 'file', 'log']) this.sql.exec(`DELETE FROM ${t} WHERE mid = ?`, id);
      this.sql.exec('DELETE FROM masjid WHERE id = ?', id);
    }
    this.sql.exec('DELETE FROM file WHERE uid = ? AND mid IS NULL', uid);
    this.sql.exec('DELETE FROM member WHERE uid = ?', uid);
    this.sql.exec('DELETE FROM keeper WHERE uid = ? AND mid IN (SELECT mid FROM keeper GROUP BY mid HAVING COUNT(*) > 1)', uid);
    this.sql.exec('UPDATE OR IGNORE keeper SET uid = \'\' WHERE uid = ?', uid); // the masjid stays in books(), for the backups
    this.sql.exec('DELETE FROM report WHERE uid = ?', uid);
    this.sql.exec('DELETE FROM invite WHERE by = ?', uid);
    this.sql.exec('UPDATE log SET uid = \'\' WHERE uid = ?', uid);
    this.sql.exec('UPDATE file SET uid = \'\' WHERE uid = ?', uid);
    this.sql.exec('UPDATE masjid SET applicant = \'\' WHERE applicant = ?', uid);
    return keys;
  }
  exportUser(uid) {
    return {
      teams: this.mine(uid).map((m) => ({ id: m.id, name: m.name, role: m.role })),
      registered: this.all('SELECT * FROM masjid WHERE applicant = ?', uid).map(mRow).map(({ review, ...m }) => m),
      reports: this.all('SELECT mid, about, text, at FROM report WHERE uid = ?', uid),
    };
  }
  dump() { return Object.fromEntries(TABLES.map((t) => [t, this.all(`SELECT * FROM ${t}`)])); }
  /** Puts back the rows of a dump that are missing; returns how many masjids came back. */
  restore(d) {
    const count = () => this.one('SELECT COUNT(*) AS n FROM masjid').n;
    const before = count();
    for (const t of TABLES) {
      for (const row of d?.[t] ?? []) {
        const cols = Object.keys(row).filter((c) => /^[a-z_]+$/.test(c));
        if (cols.length) this.sql.exec(`INSERT OR IGNORE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => row[c] ?? null));
      }
    }
    return count() - before;
  }
}

/** The directory's methods, called from the Worker (errors keep their status; see deskClient in qa.js). */
export function directoryClient(env) {
  if (!env.MASJIDS) return null;
  const stub = env.MASJIDS.get(env.MASJIDS.idFromName('directory'));
  return new Proxy({}, { get: (_, name) => async (...args) => {
    const r = await stub.run(String(name), args);
    if (r && 'err' in r) throw fail(r.err, r.status ?? 400);
    return r?.ok;
  } });
}

// =====================================================================================================================
// One masjid's followers and the notices on their way to them.
// =====================================================================================================================
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
/** A follower's push subscription: only the browsers' own push services, so the server never posts anywhere else. */
export function cleanFollower(b, testHost = '') {
  const s = b?.subscription;
  let u;
  try { u = new URL(s?.endpoint); } catch { throw fail('a push subscription is needed'); }
  const ok = u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname);
  if (!(ok || (testHost && u.host === testHost)) || !s.keys?.p256dh || !s.keys?.auth || u.href.length > 1000) throw fail('a push subscription is needed');
  return { endpoint: u.href, p256dh: String(s.keys.p256dh).slice(0, 200), auth: String(s.keys.auth).slice(0, 60), lang: LANGS.includes(b.lang) ? b.lang : 'en' };
}
const BATCH = 25; // a Worker may make 50 requests a run on the free plan

export class FollowerStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec('CREATE TABLE IF NOT EXISTS f (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, lang TEXT, at INTEGER)');
    sql.exec('CREATE TABLE IF NOT EXISTS job (id INTEGER PRIMARY KEY AUTOINCREMENT, notice TEXT, cursor TEXT, at INTEGER)');
  }
  all(q, ...args) { return [...this.sql.exec(q, ...args)]; }
  count() { return this.all('SELECT COUNT(*) AS n FROM f')[0].n; }
  follow(f, now) {
    if (this.count() >= LIMITS.followers && !this.all('SELECT 1 AS x FROM f WHERE endpoint = ?', f.endpoint).length) throw fail('this masjid cannot take more followers right now', 503);
    this.sql.exec('INSERT OR REPLACE INTO f (endpoint, p256dh, auth, lang, at) VALUES (?, ?, ?, ?, ?)', f.endpoint, f.p256dh, f.auth, f.lang, now);
  }
  unfollow(endpoint) { this.sql.exec('DELETE FROM f WHERE endpoint = ?', endpoint); }
  /** notice: { tag, id, words: { en: { title, body }, … } } */
  queue(notice, now) { if (this.count()) this.sql.exec('INSERT INTO job (notice, cursor, at) VALUES (?, \'\', ?)', JSON.stringify(notice), now); }
  /** Sends the next batch with send(follower, payload) → status. Returns whether there is more to send. */
  async step(send, now) {
    const [job] = this.all('SELECT * FROM job ORDER BY id LIMIT 1');
    if (!job) return false;
    const n = JSON.parse(job.notice);
    const batch = now - job.at > 6 * 3600000 ? [] : this.all('SELECT * FROM f WHERE endpoint > ? ORDER BY endpoint LIMIT ?', job.cursor, BATCH);
    // Moved on before sending: a run that dies and is retried never sends the same notice twice.
    if (batch.length < BATCH) this.sql.exec('DELETE FROM job WHERE id = ?', job.id);
    else this.sql.exec('UPDATE job SET cursor = ? WHERE id = ?', batch.at(-1).endpoint, job.id);
    await Promise.all(batch.map(async (f) => {
      const w = n.words[f.lang] ?? n.words.en;
      const status = await send(f, JSON.stringify({ ...w, tag: n.tag, kind: 'masjid', id: n.id })).catch(() => 0);
      if (status === 404 || status === 410) this.unfollow(f.endpoint);
    }));
    return this.all('SELECT COUNT(*) AS n FROM job')[0].n > 0;
  }
}
export const sendTo = (vapid, subject) => (f, payload) => sendPush({ endpoint: f.endpoint, keys: { p256dh: f.p256dh, auth: f.auth } }, payload, vapid, subject, { ttl: 6 * 3600 });

// =====================================================================================================================
// Routes: /masjids/…
// =====================================================================================================================
const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'content-type': 'application/json' } });
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** h: as for qaRoutes. Returns a Response, or null when the path is not one of these. */
export async function masjidRoutes(h) {
  const { request, env, path, headers, store, secret, now } = h;
  const method = request.method;
  const dir = directoryClient(env);
  if (!dir) throw fail('masjids are not set up on this server', 503);
  const files = env.FILES ?? null;
  const url = new URL(request.url);
  const own = (id) => env.MASJID.get(env.MASJID.idFromName(id));
  const verified = async (id) => { const m = await dir.masjid(id); if (m?.status !== 'verified') throw fail('this masjid is not in the network', 404); return m; };
  const readBody = async () => { const b = await request.json().catch(() => null); return b && typeof b === 'object' ? b : {}; };

  // ---- Open to everyone ----
  if (path === '/masjids' && method === 'GET') return json({ masjids: await dir.near(cleanArea(url.searchParams.get('area'))) }, 200, headers);
  if (path === '/masjids/search' && method === 'GET') return json({ masjids: await dir.search(url.searchParams.get('q') || '') }, 200, headers);
  const one = path.match(/^\/masjids\/(m[a-z0-9]{9})(?:\/([a-z]+)(?:\/([A-Za-z0-9_-]+))?)?$/);
  if (one && !one[2] && method === 'GET') return json({ masjid: publicMasjid(await verified(one[1])) }, 200, headers);
  if (one?.[2] === 'accounts' && method === 'GET') { await verified(one[1]); return json({ accounts: await bookClient(env, one[1]).open(now) }, 200, headers); }
  if (one?.[2] === 'follow' && method === 'POST') {
    await verified(one[1]);
    const r = await own(one[1]).follow(cleanFollower(await readBody(), env.PUSH_TEST_HOST), now);
    if (r?.err) throw fail(r.err, r.status);
    return json({ ok: true }, 200, headers);
  }
  if (one?.[2] === 'unfollow' && method === 'POST') { await own(one[1]).unfollow(String((await readBody()).endpoint ?? '')); return json({ ok: true }, 200, headers); }

  // ---- Everything below needs a signed-in account ----
  const uid = await h.sessionUid();
  const account = await store(`user:${uid}`).get('account');
  if (!account) throw fail('this account no longer exists', 401);
  // Super admins only: applications hold committee members' phone numbers.
  const desk = deskClient(env);
  const admin = (await accessOf(env, account, uid, desk)).role === 'super';
  const person = account.profile?.name || '';

  const readFile = async () => {
    const type = String(request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const kind = fileKind(type);
    if (!['image', 'pdf'].includes(kind)) throw fail('add a photo or a PDF');
    if (Number(request.headers.get('content-length') || 0) > LIMITS.fileBytes) throw fail('the file is too large (10 MB at most)', 413);
    const data = await request.arrayBuffer();
    if (!data.byteLength) throw fail('the file is empty');
    if (data.byteLength > LIMITS.fileBytes) throw fail('the file is too large (10 MB at most)', 413);
    let name = 'file';
    try { name = line(decodeURIComponent(request.headers.get('x-file-name') || 'file'), 120).replace(/[\\/]/g, '_') || 'file'; } catch { /* a badly encoded name */ }
    return { data, name, type, kind };
  };
  if (path === '/masjids/upload' && method === 'POST') {
    if (!files) throw fail('photos cannot be added yet; the admin will ask for them by phone', 503);
    const { data, name, type, kind } = await readFile();
    const key = `masjid/${uid}/${now.toString(36)}-${rid(6)}`;
    await dir.addFile({ key, uid, name, type, kind, at: now }); // first: it also enforces the daily limit
    await files.put(key, data, { httpMetadata: { contentType: type } });
    return json({ key, name, kind }, 200, headers);
  }
  if (one?.[2] === 'bills' && method === 'POST') { // a photo or PDF of a bill, for the masjid's team only
    if (!files) throw fail('photos cannot be added on this server yet', 503);
    await verified(one[1]);
    if (!(await dir.role(one[1], uid))) throw fail('only this masjid\'s team can do this', 403);
    const f = await readFile();
    const key = `masjid-bills/${one[1]}/${now.toString(36)}-${rid(8)}`;
    await dir.keeps(one[1], uid);
    await bookClient(env, one[1]).addBill({ key, uid, name: f.name, type: f.type, kind: f.kind, at: now });
    await files.put(key, f.data, { httpMetadata: { contentType: f.type } });
    return json({ key, name: f.name, kind: f.kind }, 200, headers);
  }
  const body = method === 'POST' || method === 'PUT' ? await readBody() : {};

  if (path === '/masjids/mine' && method === 'GET') return json({ masjids: await dir.mine(uid), admin, name: person, files: Boolean(files), counts: admin ? await dir.counts() : undefined }, 200, headers);
  if (path === '/masjids' && method === 'POST') {
    const m = await dir.register(uid, cleanRegistration(body), person, now);
    return json({ masjid: { ...publicMasjid(m), status: m.status, role: 'lead' } }, 200, headers);
  }
  if (path === '/masjids/join' && method === 'POST') return json(await dir.join(await sha(String(body.token ?? '')), uid, person, now), 200, headers);

  /** A stored photo or PDF with a link that works for an hour. */
  const link = async (f) => (files ? { name: f.name, kind: f.kind, url: `${url.origin}/qa/file?t=${encodeURIComponent(await signToken(secret, { kind: 'file', key: f.key, type: f.type, name: f.name, exp: now + 3600000 }))}` } : { name: f.name, kind: f.kind });

  // ---- The admin ----
  if (path === '/masjids/admin' && method === 'GET') {
    if (!admin) throw fail('only the admin can do this', 403);
    const status = url.searchParams.get('status') || 'pending';
    const list = await dir.list(['pending', 'verified', 'suspended', 'rejected'].includes(status) ? status : 'pending');
    const out = [];
    for (const m of list) out.push({ ...m, proof: await Promise.all((await dir.files(m.id)).map(link)) });
    return json({ masjids: out, counts: await dir.counts(), reports: await dir.reports() }, 200, headers);
  }

  if (!one) return null;
  const [, id, action, arg] = one;
  const m = await dir.masjid(id);
  if (!m) throw fail('this masjid is not in the network', 404);
  if (action === 'decide' && method === 'POST') {
    if (!admin) throw fail('only the admin can do this', 403);
    const after = await dir.decide(id, String(body.status ?? ''), body, uid, now);
    await desk?.log({ at: now, kind: 'admin', actor: uid, actorName: person || account.email || '', action: `masjid.${after.status}`, target: id, detail: { name: after.name } }).catch(() => {});
    return json({ masjid: after }, 200, headers);
  }
  if (action === 'report' && !arg && method === 'POST') { await verified(id); await dir.report(id, uid, body, now); return json({ ok: true }, 200, headers); }

  const mine = await dir.role(id, uid);
  const role = mine ?? (admin ? 'admin' : null);
  if (!role) throw fail('only this masjid\'s team can do this', 403);
  const lead = role === 'lead' || admin;
  const needLead = () => { if (!lead) throw fail('only a masjid lead can do this', 403); };
  const working = () => { if (['rejected', 'suspended'].includes(m.status)) throw fail('this masjid is not active; see the reason on its card', 409); };
  const seen = (x) => ({ ...publicMasjid(x), status: x.status, role });

  if (action === 'times' && method === 'PUT') {
    working();
    const times = cleanTimes(body.times);
    const from = body.from ? cleanFrom(body.from, now) : '';
    const { masjid, was } = await dir.setTimes(id, times, from, uid, role, now);
    // Followers hear only of a real change, once, in their own language.
    let told = false;
    if (m.status === 'verified' && changedKeys(was, times).length) {
      await own(id).notify({ id, tag: `masjid-${id}-times${from ? '-next' : ''}`, words: Object.fromEntries(LANGS.map((lang) => [lang, timesNotice(m.name, was, times, { from, lang })])) }, now);
      told = true;
    }
    return json({ masjid: seen(masjid), told }, 200, headers);
  }
  if (action === 'confirm' && method === 'POST') { working(); return json({ masjid: seen(await dir.confirm(id, uid, role, now)) }, 200, headers); }
  if (action === 'next' && method === 'DELETE') { working(); return json({ masjid: seen(await dir.dropNext(id, uid, now)) }, 200, headers); }
  if (action === 'details' && method === 'PUT') { needLead(); working(); return json({ masjid: seen(await dir.setDetails(id, cleanDetails(body), uid, now)) }, 200, headers); }
  if (action === 'team' && method === 'GET') { needLead(); return json({ ...(await dir.team(id, now)), me: uid }, 200, headers); }
  if (action === 'invites' && method === 'POST') {
    needLead(); working();
    const token = rid(16);
    await dir.invite(id, { hash: await sha(token), role: String(body.role ?? ''), name: body.name, by: uid }, now);
    return json({ token, days: LIMITS.inviteDays }, 200, headers);
  }
  if (action === 'invites' && arg && method === 'DELETE') { needLead(); await dir.cancelInvite(id, arg); return json({ ok: true }, 200, headers); }
  if (action === 'members' && arg && method === 'DELETE') { if (arg !== uid) needLead(); await dir.leave(id, arg, uid, now); return json({ ok: true }, 200, headers); }

  // ---- The accounts. The app's admin may look, but only the masjid's own team enters and approves. ----
  if (['book', 'entries', 'close', 'export'].includes(action)) {
    const book = bookClient(env, id);
    const q = url.searchParams;
    if (action === 'book' && !arg && method === 'GET') {
      const v = await book.view(q.get('month') || '', now);
      const links = async (l) => Promise.all((l ?? []).map(async (e) => ({ ...e, uid: undefined, mine: e.uid === uid, bills: await Promise.all(e.bills.map(link)) })));
      return json({ ...v, waiting: await links(v.waiting), entries: await links(v.entries), role, leads: await dir.leads(id), files: Boolean(files) }, 200, headers);
    }
    if (action === 'export' && !arg && method === 'GET') {
      needLead();
      const from = String(q.get('from')), to = String(q.get('to'));
      if (![from, to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw fail('choose the date');
      return json({ entries: (await book.range(from, to)).map((e) => ({ ...e, uid: undefined, bills: e.bills.map((f) => f.name) })) }, 200, headers);
    }
    if (method === 'GET') return null;
    if (m.status !== 'verified') throw fail('the accounts open once the masjid is verified', 409);
    if (!mine) throw fail('only this masjid\'s team can do this', 403);
    const leadOnly = () => { if (mine !== 'lead') throw fail('only a masjid lead can do this', 403); };
    await dir.keeps(id, uid);
    const done = async (what, r) => { await dir.wrote(id, uid, what, now); return json({ ok: true, id: r }, 200, headers); };
    if (action === 'book' && !arg && method === 'POST') { leadOnly(); return done('set up', await (body.again ? book.reopen(body, uid, person, now) : book.setup(body, uid, person, now))); }
    if (action === 'book' && !arg && method === 'PUT') { leadOnly(); return json({ settings: await book.change(body) }, 200, headers); }
    if (action === 'close' && !arg && method === 'POST') { leadOnly(); await book.close(body, uid, person, now); return done(`closed ${body.month}`); }
    if (action === 'entries' && !arg && method === 'POST') return done('entered', await book.enter(body, uid, person, Boolean(files), now));
    if (action === 'entries' && arg && method === 'POST') {
      const n = Number(arg);
      if (body.do === 'withdraw') { await book.withdraw(n, uid, now); return done(`withdrew ${n}`); }
      if (body.do === 'correct') return done(`corrects ${n}`, await book.correct(n, body.reason, uid, person, now));
      leadOnly();
      if (body.do === 'approve') { await book.approve(n, uid, person, now); return done(`approved ${n}`); }
      if (body.do === 'decline') { await book.decline(n, body.reason, uid, person, now); return done(`declined ${n}`); }
    }
    return null;
  }
  if (action === 'reports' && arg && method === 'POST') { needLead(); await dir.reportDone(arg, id); return json({ ok: true }, 200, headers); }
  return null;
}
