// Ask a Mufti: questions from the app's users, answered by muftis whom the admin has checked and added.
// Questions are private to the asker, the muftis and the admin; an asker may share an answered question
// anonymously (the words only, never their name or files). Voice notes and files are kept in Cloudflare R2 (the FILES
// binding); without it, questions and answers are text only. Everything about questions lives in one Durable Object
// ('desk', SQLite), so taking a question is atomic: two muftis can never answer the same one at once.
import { normEmail, hashPassword, sendEmail } from './auth.js';
import { signToken, readToken } from './tokens.js';
import { runBackup, listBackups, restoreBackup, exportUser, PREFIX } from './backup.js';

export const MADHHABS = ['hanafi', 'shafii', 'maliki', 'hanbali', 'ahlehadith', 'any'];
export const LANGS = ['en', 'ur', 'ar', 'hi', 'bn'];
export const LIMITS = { text: 5000, title: 120, files: 5, fileBytes: 10 * 1024 * 1024, perDay: 5, bio: 600 };
export const FILE_TYPES = {
  'audio/webm': 'audio', 'audio/ogg': 'audio', 'audio/mp4': 'audio', 'audio/mpeg': 'audio', 'audio/aac': 'audio', 'audio/x-m4a': 'audio', 'audio/wav': 'audio',
  'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'image/heic': 'image', 'application/pdf': 'pdf',
};
const CHECKS = ['identity', 'certificate', 'reference'];
const text = (v, n) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, n);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const rid = (n = 12) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, n * 2);

/**
 * The admins (secrets, comma-separated): verified accounts whose email is in ADMIN_EMAILS, or accounts whose id is in
 * ADMIN_IDS (the id the Mufti desk shows to a signed-in account; this works for a passkey account too).
 */
export const isAdmin = (env, account, uid = '') => Boolean(
  (account?.emailVerified && account.email && String(env.ADMIN_EMAILS || '').split(',').map((s) => normEmail(s)).filter(Boolean).includes(account.email))
  || (uid && String(env.ADMIN_IDS || '').split(',').map((s) => s.trim()).filter(Boolean).includes(uid)),
);

/** What an admin may be allowed to do. A super admin may do all of it, and manage the team and read the history log. */
export const PERMS = ['muftis', 'questions', 'users', 'backups'];
/** At most this many super admins: the ones named in ADMIN_IDS / ADMIN_EMAILS count, then the ones added on the desk. */
export const MAX_SUPERS = 2;
const listOf = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
export const fixedSuperCount = (env) => listOf(env.ADMIN_IDS).length + listOf(env.ADMIN_EMAILS).length;
/** The history log keeps a year. */
export const AUDIT_KEEP_MS = 365 * 86400000;

/**
 * Who this account is on the desk: { role: 'super' | 'admin' | null, perms, fixed }. The accounts in ADMIN_IDS /
 * ADMIN_EMAILS are super admins who cannot be removed from the desk; others are given a role by a super admin.
 */
export async function accessOf(env, account, uid, desk) {
  if (isAdmin(env, account, uid)) return { role: 'super', perms: [...PERMS], fixed: true };
  const st = desk ? await desk.staffOf(uid) : null;
  if (!st) return { role: null, perms: [], fixed: false };
  return { role: st.role, perms: st.role === 'super' ? [...PERMS] : st.perms.filter((x) => PERMS.includes(x)), fixed: false };
}

/** A new question from the app. Returns { title, text, madhhab, lang, share } or throws a message to show. */
export function cleanQuestion(b) {
  const body = text(b.text, LIMITS.text);
  const audio = Boolean(b.audio);
  if (!body && !audio) throw fail('write your question, or record it');
  const title = text(b.title, LIMITS.title) || body.split('\n')[0].slice(0, 80) || 'Voice question';
  const madhhab = MADHHABS.includes(b.madhhab) ? b.madhhab : 'any';
  const lang = LANGS.includes(b.lang) ? b.lang : 'en';
  return { title, text: body, madhhab, lang, share: Boolean(b.share) };
}
/** A mufti's details from the admin's form. */
export function cleanMufti(b) {
  const name = text(b.name, 80);
  if (!name) throw fail('the mufti\'s name is needed');
  const madhhab = MADHHABS.includes(b.madhhab) ? b.madhhab : 'any';
  const langs = (Array.isArray(b.languages) ? b.languages : []).filter((l) => LANGS.includes(l));
  if (!langs.length) throw fail('choose at least one language the mufti answers in');
  const v = b.verification ?? {};
  return {
    name, title: text(b.title, 60), qualification: text(b.qualification, 160), institution: text(b.institution, 120),
    madhhab, languages: [...new Set(langs)], bio: text(b.bio, LIMITS.bio),
    verification: { ...Object.fromEntries(CHECKS.map((c) => [c, Boolean(v[c])])), notes: text(v.notes, 600) },
  };
}
/** What anyone may see of a mufti: no email, no verification notes. */
export const publicMufti = (m) => ({
  uid: m.uid, name: m.name, title: m.title, qualification: m.qualification, institution: m.institution, madhhab: m.madhhab,
  languages: m.languages, bio: m.bio, verified: CHECKS.filter((c) => m.verification?.[c]), verifiedAt: m.verifiedAt, active: m.active,
});
/** A password to give a new mufti once (they must change it when they first sign in). */
export function tempPassword() {
  const words = 'noor sabr ilm huda rahma barakah salam amanah ihsan taqwa'.split(' ');
  const r = crypto.getRandomValues(new Uint32Array(3));
  return `${words[r[0] % words.length]}-${words[r[1] % words.length]}-${1000 + (r[2] % 9000)}`;
}
/** The kind of an upload from its type, or '' when it is not accepted. */
export const fileKind = (type) => FILE_TYPES[String(type || '').split(';')[0].trim().toLowerCase()] || '';

// =====================================================================================================================
// The desk: one Durable Object holding the questions, their messages, the muftis and the uploads.
// =====================================================================================================================
export const DESK_SQL = [
  `CREATE TABLE IF NOT EXISTS q (id TEXT PRIMARY KEY, uid TEXT, title TEXT, madhhab TEXT, lang TEXT, status TEXT, mufti TEXT,
    share INTEGER, created INTEGER, updated INTEGER, answered INTEGER, unread INTEGER DEFAULT 0, mufti_unread INTEGER DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS q_uid ON q (uid)',
  'CREATE INDEX IF NOT EXISTS q_status ON q (status)',
  'CREATE TABLE IF NOT EXISTS m (qid TEXT, n INTEGER, role TEXT, uid TEXT, at INTEGER, text TEXT, audio TEXT, files TEXT, PRIMARY KEY (qid, n))',
  'CREATE TABLE IF NOT EXISTS mufti (uid TEXT PRIMARY KEY, active INTEGER, madhhab TEXT, data TEXT, created INTEGER)',
  'CREATE TABLE IF NOT EXISTS up (key TEXT PRIMARY KEY, uid TEXT, qid TEXT, name TEXT, type TEXT, kind TEXT, size INTEGER, at INTEGER)',
  // Every account, for the admin's list and the backups (kept up to date when someone signs in or opens the app).
  'CREATE TABLE IF NOT EXISTS users (uid TEXT PRIMARY KEY, name TEXT, email TEXT, kind TEXT, created INTEGER, seen INTEGER, disabled INTEGER DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)',
  // The team: super admins added on the desk and admins with the areas they may use.
  'CREATE TABLE IF NOT EXISTS staff (uid TEXT PRIMARY KEY, role TEXT, perms TEXT, added_by TEXT, added INTEGER)',
  // The history log: what admins and muftis did, and accounts' sign-ins and security changes. Kept a year.
  `CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, kind TEXT, actor TEXT, actor_name TEXT,
    action TEXT, target TEXT, detail TEXT)`,
  'CREATE INDEX IF NOT EXISTS audit_at ON audit (at)',
  'CREATE INDEX IF NOT EXISTS audit_actor ON audit (actor)',
];
const TABLES = ['q', 'm', 'mufti', 'up', 'users', 'staff', 'audit'];
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const qRow = (r) => r && ({ id: r.id, uid: r.uid, title: r.title, madhhab: r.madhhab, lang: r.lang, status: r.status, mufti: r.mufti,
  share: Boolean(r.share), created: r.created, updated: r.updated, answered: r.answered, unread: Boolean(r.unread), muftiUnread: Boolean(r.mufti_unread) });
const mRow = (r) => ({ n: r.n, role: r.role, uid: r.uid, at: r.at, text: r.text, audio: r.audio ? parse(r.audio, null) : null, files: parse(r.files, []) });
const muftiRow = (r) => r && { ...parse(r.data, {}), uid: r.uid, active: Boolean(r.active), madhhab: r.madhhab, created: r.created };

/** The desk's work, on a SQL handle (the Durable Object's, or a test double with the same exec()). */
export class DeskStore {
  constructor(sql) { this.sql = sql; for (const s of DESK_SQL) sql.exec(s); }
  all(q, ...args) { return [...this.sql.exec(q, ...args)]; }
  one(q, ...args) { return this.all(q, ...args)[0] ?? null; }

  // ---- Uploads: a file belongs to its uploader until it is attached to one of their messages ----
  addUpload(u) { this.sql.exec('INSERT INTO up (key, uid, qid, name, type, kind, size, at) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)', u.key, u.uid, u.name, u.type, u.kind, u.size, u.at); }
  /** Takes the uploads `keys` of `uid` (not yet attached) for question `qid`. Throws when one is not theirs or used. */
  claim(uid, qid, keys) {
    const files = [];
    for (const key of keys) {
      const u = this.one('SELECT * FROM up WHERE key = ?', key);
      if (!u || u.uid !== uid || u.qid) throw fail('a file could not be attached; upload it again');
      files.push({ key, name: u.name, type: u.type, kind: u.kind, size: u.size });
    }
    for (const f of files) this.sql.exec('UPDATE up SET qid = ? WHERE key = ?', qid, f.key);
    return files;
  }
  /** The question a file belongs to (for deciding who may open it). */
  uploadOf(key) { return this.one('SELECT * FROM up WHERE key = ?', key); }

  // ---- Questions ----
  countSince(uid, since) { return this.one('SELECT COUNT(*) AS n FROM q WHERE uid = ? AND created > ?', uid, since).n; }
  create(uid, qn, msg, now) {
    const id = `q${now.toString(36)}${rid(3)}`;
    const audio = msg.audio ? this.claim(uid, id, [msg.audio])[0] : null;
    if (audio && audio.kind !== 'audio') throw fail('the recording is not an audio file');
    const files = this.claim(uid, id, msg.files);
    this.sql.exec('INSERT INTO q (id, uid, title, madhhab, lang, status, mufti, share, created, updated, answered, unread, mufti_unread) VALUES (?, ?, ?, ?, ?, \'open\', NULL, ?, ?, ?, NULL, 0, 0)',
      id, uid, qn.title, qn.madhhab, qn.lang, qn.share ? 1 : 0, now, now);
    this.sql.exec('INSERT INTO m (qid, n, role, uid, at, text, audio, files) VALUES (?, 0, \'asker\', ?, ?, ?, ?, ?)', id, uid, now, qn.text, audio ? JSON.stringify(audio) : null, JSON.stringify(files));
    return this.question(id);
  }
  question(id) { return qRow(this.one('SELECT * FROM q WHERE id = ?', id)); }
  messages(id) { return this.all('SELECT * FROM m WHERE qid = ? ORDER BY n', id).map(mRow); }
  mine(uid) { return this.all('SELECT * FROM q WHERE uid = ? ORDER BY updated DESC LIMIT 200', uid).map(qRow); }
  /** Open questions a mufti can take: their school (or any) and their languages. */
  open(m) {
    const rows = this.all('SELECT * FROM q WHERE status = \'open\' ORDER BY created LIMIT 300').map(qRow);
    return rows.filter((q) => (q.madhhab === 'any' || m.madhhab === 'any' || q.madhhab === m.madhhab) && m.languages.includes(q.lang));
  }
  assigned(muftiUid) { return this.all('SELECT * FROM q WHERE mufti = ? ORDER BY updated DESC LIMIT 300', muftiUid).map(qRow); }
  everything(status) {
    return (status ? this.all('SELECT * FROM q WHERE status = ? ORDER BY updated DESC LIMIT 500', status) : this.all('SELECT * FROM q ORDER BY updated DESC LIMIT 500')).map(qRow);
  }
  shared() { return this.all('SELECT * FROM q WHERE share = 1 AND answered IS NOT NULL ORDER BY answered DESC LIMIT 200').map(qRow); }
  /** A mufti takes an open question (or the admin gives it to one). Atomic: only an open question can be taken. */
  take(id, muftiUid, { force = false } = {}) {
    const q = this.question(id);
    if (!q) throw fail('this question no longer exists', 404);
    if (!force && q.status !== 'open') throw fail(q.mufti === muftiUid ? 'you have already taken this question' : 'another mufti has already taken this question', 409);
    if (q.status === 'closed') throw fail('this question is closed', 409);
    this.sql.exec('UPDATE q SET status = CASE WHEN status = \'answered\' THEN \'answered\' ELSE \'taken\' END, mufti = ?, updated = updated WHERE id = ?', muftiUid, id);
    return this.question(id);
  }
  release(id, muftiUid) {
    const q = this.question(id);
    if (!q || q.mufti !== muftiUid || q.status !== 'taken') throw fail('only a question you have taken and not answered can be handed back', 409);
    this.sql.exec('UPDATE q SET status = \'open\', mufti = NULL WHERE id = ?', id);
    return this.question(id);
  }
  /** A message in a question's thread: the asker's follow-up or the mufti's answer. */
  reply(id, role, uid, msg, now) {
    const q = this.question(id);
    if (!q) throw fail('this question no longer exists', 404);
    if (q.status === 'closed') throw fail('this question is closed', 409);
    const audio = msg.audio ? this.claim(uid, id, [msg.audio])[0] : null;
    if (audio && audio.kind !== 'audio') throw fail('the recording is not an audio file');
    const files = this.claim(uid, id, msg.files);
    const n = this.one('SELECT COALESCE(MAX(n), -1) + 1 AS n FROM m WHERE qid = ?', id).n;
    this.sql.exec('INSERT INTO m (qid, n, role, uid, at, text, audio, files) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, n, role, uid, now, msg.text, audio ? JSON.stringify(audio) : null, JSON.stringify(files));
    if (role === 'mufti') this.sql.exec('UPDATE q SET status = \'answered\', answered = COALESCE(answered, ?), updated = ?, unread = 1, mufti_unread = 0 WHERE id = ?', now, now, id);
    else this.sql.exec('UPDATE q SET status = CASE WHEN mufti IS NULL THEN \'open\' ELSE \'taken\' END, updated = ?, mufti_unread = 1 WHERE id = ?', now, id);
    return this.question(id);
  }
  seen(id, role) { this.sql.exec(role === 'asker' ? 'UPDATE q SET unread = 0 WHERE id = ?' : 'UPDATE q SET mufti_unread = 0 WHERE id = ?', id); }
  setShare(id, share) { this.sql.exec('UPDATE q SET share = ? WHERE id = ?', share ? 1 : 0, id); return this.question(id); }
  close(id) { this.sql.exec('UPDATE q SET status = \'closed\' WHERE id = ?', id); return this.question(id); }
  /** Deletes a question; returns the file keys to delete from storage. */
  remove(id) {
    const keys = this.all('SELECT key FROM up WHERE qid = ?', id).map((r) => r.key);
    this.sql.exec('DELETE FROM m WHERE qid = ?', id);
    this.sql.exec('DELETE FROM up WHERE qid = ?', id);
    this.sql.exec('DELETE FROM q WHERE id = ?', id);
    return keys;
  }
  /** Everything of a user (when they delete their account): their questions and uploads. Returns file keys. */
  removeUser(uid) {
    const keys = this.all('SELECT key FROM up WHERE uid = ?', uid).map((r) => r.key);
    for (const { id } of this.all('SELECT id FROM q WHERE uid = ?', uid)) this.remove(id);
    this.sql.exec('DELETE FROM up WHERE uid = ?', uid);
    return keys;
  }

  // ---- Users (the admin's list) ----
  touchUser(u) {
    this.sql.exec(`INSERT INTO users (uid, name, email, kind, created, seen, disabled) VALUES (?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(uid) DO UPDATE SET name = excluded.name, email = excluded.email, kind = excluded.kind, seen = excluded.seen`,
    u.uid, u.name || '', u.email || '', u.kind || '', u.created || u.seen, u.seen);
  }
  /** A deleted account: off the users list and the team, and its own sign-in history goes with it. */
  dropUser(uid) {
    this.sql.exec('DELETE FROM users WHERE uid = ?', uid);
    this.sql.exec('DELETE FROM staff WHERE uid = ?', uid);
    this.sql.exec("DELETE FROM audit WHERE actor = ? AND kind = 'security'", uid);
    this.sql.exec("UPDATE audit SET actor_name = '' WHERE actor = ?", uid);
  }

  // ---- The team ----
  staffOf(uid) { const r = this.one('SELECT * FROM staff WHERE uid = ?', uid); return r && { uid: r.uid, role: r.role, perms: parse(r.perms, []), addedBy: r.added_by, added: r.added }; }
  staff() { return this.all('SELECT * FROM staff ORDER BY added').map((r) => ({ uid: r.uid, role: r.role, perms: parse(r.perms, []), addedBy: r.added_by, added: r.added })); }
  saveStaff(uid, role, perms, by, now) {
    const was = this.staffOf(uid);
    this.sql.exec('INSERT OR REPLACE INTO staff (uid, role, perms, added_by, added) VALUES (?, ?, ?, ?, ?)', uid, role, JSON.stringify(perms), was?.addedBy ?? by, was?.added ?? now);
    return this.staffOf(uid);
  }
  removeStaff(uid) { this.sql.exec('DELETE FROM staff WHERE uid = ?', uid); }
  superCount() { return this.one("SELECT COUNT(*) AS n FROM staff WHERE role = 'super'").n; }

  // ---- The history log ----
  log(e) {
    this.sql.exec('INSERT INTO audit (at, kind, actor, actor_name, action, target, detail) VALUES (?, ?, ?, ?, ?, ?, ?)',
      e.at, e.kind || 'admin', e.actor || '', String(e.actorName || '').slice(0, 80), e.action, String(e.target || ''), e.detail ? JSON.stringify(e.detail) : null);
  }
  /** The newest entries first, 50 at a time (before: an entry id), optionally of one kind or about one account. */
  history({ before = 0, kind = '', who = '', limit = 50 } = {}) {
    const w = [], a = [];
    if (before) { w.push('id < ?'); a.push(before); }
    if (kind) { w.push('kind = ?'); a.push(kind); }
    if (who) { w.push('(actor = ? OR target = ?)'); a.push(who, who); }
    return this.all(`SELECT * FROM audit ${w.length ? `WHERE ${w.join(' AND ')}` : ''} ORDER BY id DESC LIMIT ?`, ...a, Math.min(200, limit))
      .map((r) => ({ id: r.id, at: r.at, kind: r.kind, actor: r.actor, actorName: r.actor_name, action: r.action, target: r.target, detail: r.detail ? parse(r.detail, null) : null }));
  }
  /** Entries older than `before` (ms) go. Returns how many. */
  pruneHistory(before) { const n = this.one('SELECT COUNT(*) AS n FROM audit WHERE at < ?', before).n; this.sql.exec('DELETE FROM audit WHERE at < ?', before); return n; }
  /** The users matching `q` (name, email or id), newest first, a page at a time; and how many there are. */
  users({ q = '', offset = 0, limit = 50 } = {}) {
    const like = `%${String(q).toLowerCase().replace(/[%_]/g, '')}%`;
    const where = q ? 'WHERE lower(name) LIKE ? OR lower(email) LIKE ? OR uid LIKE ?' : '';
    const args = q ? [like, like, like] : [];
    const total = this.one(`SELECT COUNT(*) AS n FROM users ${where}`, ...args).n;
    const rows = this.all(`SELECT * FROM users ${where} ORDER BY created DESC LIMIT ? OFFSET ?`, ...args, Math.min(200, limit), Math.max(0, offset));
    const stats = this.one(`SELECT COUNT(*) AS all_, SUM(CASE WHEN seen > ? THEN 1 ELSE 0 END) AS week, SUM(disabled) AS off FROM users`, Date.now() - 7 * 86400000);
    return { total, users: rows.map((r) => ({ ...r, disabled: Boolean(r.disabled) })), stats: { users: stats.all_, activeWeek: stats.week || 0, disabled: stats.off || 0 } };
  }
  user(uid) { const r = this.one('SELECT * FROM users WHERE uid = ?', uid); return r && { ...r, disabled: Boolean(r.disabled) }; }
  setDisabled(uid, off) { this.sql.exec('UPDATE users SET disabled = ? WHERE uid = ?', off ? 1 : 0, uid); return this.user(uid); }
  /** A user's questions with their conversations (for exporting their data). */
  exportUser(uid) { return this.mine(uid).map((q) => ({ ...q, messages: this.messages(q.id) })); }

  // ---- Backups ----
  /** Every row of every table. */
  dump() { return Object.fromEntries(TABLES.map((t) => [t, this.all(`SELECT * FROM ${t}`)])); }
  /** Puts back the rows of a dump that are missing (rows already here are kept as they are). Returns counts. */
  restore(d) {
    const out = {};
    for (const t of TABLES) {
      let n = 0;
      for (const row of d?.[t] ?? []) {
        const cols = Object.keys(row).filter((c) => /^[a-z_]+$/.test(c));
        if (!cols.length) continue;
        const before = this.one(`SELECT COUNT(*) AS n FROM ${t}`).n;
        this.sql.exec(`INSERT OR IGNORE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => row[c] ?? null));
        if (this.one(`SELECT COUNT(*) AS n FROM ${t}`).n > before) n += 1;
      }
      out[t] = n;
    }
    return out;
  }
  getMeta(k) { const r = this.one('SELECT v FROM meta WHERE k = ?', k); return r ? parse(r.v, null) : null; }
  setMeta(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }

  // ---- Muftis ----
  saveMufti(uid, data, active, now) {
    const was = muftiRow(this.one('SELECT * FROM mufti WHERE uid = ?', uid));
    this.sql.exec('INSERT OR REPLACE INTO mufti (uid, active, madhhab, data, created) VALUES (?, ?, ?, ?, ?)', uid, active ? 1 : 0, data.madhhab, JSON.stringify(data), was?.created ?? now);
    return this.mufti(uid);
  }
  mufti(uid) { return muftiRow(this.one('SELECT * FROM mufti WHERE uid = ?', uid)); }
  muftis({ activeOnly = false } = {}) {
    return this.all(`SELECT * FROM mufti ${activeOnly ? 'WHERE active = 1' : ''} ORDER BY created`).map(muftiRow);
  }
}

/**
 * The desk object's methods, called from the Worker. Errors inside a Durable Object lose their status on the way
 * back, so the object answers { ok } or { err, status } (see Desk.run) and this turns them back into errors.
 */
export function deskClient(env) {
  if (!env.DESK) return null;
  const stub = env.DESK.get(env.DESK.idFromName('desk'));
  return new Proxy({}, { get: (_, name) => async (...args) => {
    const r = await stub.run(String(name), args);
    if (r && 'err' in r) throw fail(r.err, r.status ?? 400);
    return r?.ok;
  } });
}

// =====================================================================================================================
// Routes: /qa/… for askers and muftis, /admin/… for the admin.
// =====================================================================================================================
const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'content-type': 'application/json' } });

/**
 * h: { request, env, path, headers, store(name), secret, now, sessionUid() }. Returns a Response, or null when the
 * path is not one of these.
 */
export async function qaRoutes(h) {
  const { request, env, path, headers, store, secret, now } = h;
  const method = request.method;
  const desk = deskClient(env);
  if (!desk) throw fail('questions are not set up on this server', 503);
  const files = env.FILES ?? null;

  // The file link: signed and short-lived, so <audio> and <img> can open it without a header.
  if (path === '/qa/file' && method === 'GET') {
    const u = new URL(request.url);
    const p = await readToken(secret, u.searchParams.get('t') || '', 'file');
    if (!p || !files) return new Response('not found', { status: 404, headers });
    const obj = await files.get(p.key);
    if (!obj) return new Response('not found', { status: 404, headers });
    return new Response(obj.body, { headers: { ...headers, 'content-type': p.type || 'application/octet-stream', 'cache-control': 'private, max-age=3600',
      'content-disposition': `${p.kind === 'pdf' ? 'inline' : 'inline'}; filename*=UTF-8''${encodeURIComponent(p.name || 'file')}`, 'x-content-type-options': 'nosniff' } });
  }
  // Answered questions that their askers chose to share: the words only, no names, no files.
  if (path === '/qa/shared' && method === 'GET') {
    const list = await desk.shared();
    const ms = Object.fromEntries((await desk.muftis({})).map((m) => [m.uid, publicMufti(m)]));
    const out = [];
    for (const q of list.slice(0, 100)) {
      const msgs = (await desk.messages(q.id)).map((m) => ({ role: m.role, at: m.at, text: m.text }));
      out.push({ id: q.id, title: q.title, madhhab: q.madhhab, lang: q.lang, answered: q.answered, mufti: ms[q.mufti] ? { name: ms[q.mufti].name, title: ms[q.mufti].title } : null, messages: msgs });
    }
    return json({ questions: out }, 200, headers);
  }
  if (path === '/qa/muftis' && method === 'GET') {
    return json({ muftis: (await desk.muftis({ activeOnly: true })).map(publicMufti), files: Boolean(files) }, 200, headers);
  }

  // Everything below needs a signed-in account.
  const uid = await h.sessionUid();
  const user = store(`user:${uid}`);
  const account = await user.get('account');
  if (!account) throw fail('this account no longer exists', 401);
  const access = await accessOf(env, account, uid, desk);
  const admin = Boolean(access.role);
  const can = (perm) => access.perms.includes(perm);
  const actorName = account.profile?.name || account.email || '';
  const log = (action, target = '', detail = null, kind = 'admin') => desk.log({ at: now, kind, actor: uid, actorName, action, target, detail }).catch(() => {});
  const me = await desk.mufti(uid);
  const mufti = me?.active ? me : null;
  const body = method === 'POST' || method === 'PUT' ? (path === '/qa/upload' ? null : await request.json().catch(() => ({}))) : {};

  // A link to each file for this viewer, for an hour.
  const link = async (f) => (f && files ? { ...f, url: `${new URL(request.url).origin}/qa/file?t=${encodeURIComponent(await signToken(secret, { kind: 'file', key: f.key, type: f.type, name: f.name, exp: now + 3600000 }))}` } : f);
  const thread = async (q, role) => {
    const msgs = await desk.messages(q.id);
    const ms = {};
    for (const m of msgs) {
      if (m.role === 'mufti' && !ms[m.uid]) { const x = await desk.mufti(m.uid); ms[m.uid] = x ? publicMufti(x) : { name: 'Mufti' }; }
    }
    const out = [];
    for (const m of msgs) {
      out.push({ ...m, uid: undefined, mufti: m.role === 'mufti' ? { name: ms[m.uid]?.name, title: ms[m.uid]?.title } : undefined,
        audio: await link(m.audio), files: await Promise.all(m.files.map(link)) });
    }
    const assigned = q.mufti ? await desk.mufti(q.mufti) : null;
    const asker = role === 'asker' ? null : await store(`user:${q.uid}`).get('account');
    return json({ question: { ...q, uid: undefined, askerName: role === 'asker' ? undefined : asker?.profile?.name || 'A user', mufti: assigned ? publicMufti(assigned) : null },
      messages: out, role, files: Boolean(files) }, 200, headers);
  };
  const cleanMsg = (b) => {
    const files_ = (Array.isArray(b.files) ? b.files : []).map(String).slice(0, LIMITS.files);
    if (files_.length && !files) throw fail('attachments are not set up on this server yet');
    return { text: text(b.text, LIMITS.text), audio: b.audio ? String(b.audio) : null, files: files_ };
  };
  // Who may see a question: its asker, the mufti it is with, any mufti while it is open and theirs to take, the admin.
  const roleIn = (q) => {
    if (q.uid === uid) return 'asker';
    if (mufti && (q.mufti === uid || q.status === 'open')) return 'mufti';
    if (can('questions')) return 'admin';
    return null;
  };

  if (path === '/qa/me' && method === 'GET') {
    return json({ id: uid, admin, role: access.role, perms: access.perms, fixed: access.fixed, mufti: me ? { ...publicMufti(me), verification: me.verification } : null, mustChange: Boolean(account.mustChange), name: account.profile?.name, email: account.email || '', files: Boolean(files) }, 200, headers);
  }
  if (path === '/qa/upload' && method === 'POST') {
    if (!files) throw fail('attachments are not set up on this server yet', 503);
    const type = String(request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const kind = fileKind(type);
    if (!kind) throw fail('this kind of file cannot be attached: use a photo, a PDF or a voice note');
    const size = Number(request.headers.get('content-length') || 0);
    if (size > LIMITS.fileBytes) throw fail('the file is too large (10 MB at most)', 413);
    const data = await request.arrayBuffer();
    if (data.byteLength > LIMITS.fileBytes) throw fail('the file is too large (10 MB at most)', 413);
    if (!data.byteLength) throw fail('the file is empty');
    const name = text(decodeURIComponent(request.headers.get('x-file-name') || 'file'), 120).replace(/[\\/]/g, '_') || 'file';
    const key = `qa/${uid}/${now.toString(36)}-${rid(6)}`;
    await files.put(key, data, { httpMetadata: { contentType: type } });
    await desk.addUpload({ key, uid, name, type, kind, size: data.byteLength, at: now });
    return json({ key, name, type, kind, size: data.byteLength }, 200, headers);
  }
  if (path === '/qa/questions' && method === 'POST') {
    const qn = cleanQuestion(body);
    if ((await desk.countSince(uid, now - 24 * 3600000)) >= LIMITS.perDay) throw fail(`you can ask ${LIMITS.perDay} questions a day; please wait for the answers`, 429);
    const msg = cleanMsg(body);
    const q = await desk.create(uid, qn, { ...msg, text: qn.text }, now);
    return json({ question: { ...q, uid: undefined } }, 200, headers);
  }
  if (path === '/qa/mine' && method === 'GET') {
    return json({ questions: (await desk.mine(uid)).map((q) => ({ ...q, uid: undefined })) }, 200, headers);
  }
  if (path === '/qa/inbox' && method === 'GET') {
    if (!mufti) throw fail('only muftis can see this', 403);
    const strip = (q) => ({ ...q, uid: undefined });
    return json({ open: (await desk.open(mufti)).map(strip), mine: (await desk.assigned(uid)).map(strip) }, 200, headers);
  }
  const qm = path.match(/^\/qa\/questions\/([a-z0-9]+)(?:\/(take|release|reply|share|close|assign|seen))?$/);
  if (qm) {
    const [, id, action] = qm;
    const q = await desk.question(id);
    if (!q) throw fail('this question no longer exists', 404);
    const role = roleIn(q);
    if (!role) throw fail('this question is not yours to see', 403);
    if (!action && method === 'GET') {
      if (role === 'asker' && q.unread) await desk.seen(id, 'asker');
      if (role === 'mufti' && q.mufti === uid && q.muftiUnread) await desk.seen(id, 'mufti');
      return thread(q, role);
    }
    if (!action && method === 'DELETE') {
      if (role !== 'asker' && role !== 'admin') throw fail('only the asker can delete a question', 403);
      for (const key of await desk.remove(id)) await files?.delete(key);
      if (role === 'admin') await log('question.delete', id, { title: q.title });
      return json({ ok: true }, 200, headers);
    }
    if (action === 'take' && method === 'POST') {
      if (!mufti) throw fail('only muftis can take questions', 403);
      await desk.take(id, uid); await log('question.take', id, { title: q.title }, 'mufti');
      return thread(await desk.question(id), 'mufti');
    }
    if (action === 'release' && method === 'POST') { await desk.release(id, uid); await log('question.release', id, { title: q.title }, 'mufti'); return json({ ok: true }, 200, headers); }
    if (action === 'assign' && method === 'POST') {
      if (!can('questions')) throw fail('only an admin with access to questions can assign them', 403);
      const to = await desk.mufti(String(body.mufti || ''));
      if (!to?.active) throw fail('choose an active mufti');
      await desk.take(id, to.uid, { force: true });
      await log('question.assign', id, { title: q.title, to: to.uid, toName: to.name });
      return json({ question: await desk.question(id) }, 200, headers);
    }
    if (action === 'reply' && method === 'POST') {
      const msg = cleanMsg(body);
      if (!msg.text && !msg.audio) throw fail('write your answer, or record it');
      if (role === 'asker') { await desk.reply(id, 'asker', uid, msg, now); return thread(await desk.question(id), 'asker'); }
      if (role !== 'mufti' || q.mufti !== uid) throw fail(q.status === 'open' ? 'take the question first, so no one else answers it at the same time' : 'this question is with another mufti', 409);
      const after = await desk.reply(id, 'mufti', uid, msg, now);
      await log('question.answer', id, { title: q.title, voice: Boolean(msg.audio), files: msg.files.length }, 'mufti');
      // Tell the asker by email (no words of the question or answer in it), when email is set up.
      const asker = await store(`user:${q.uid}`).get('account');
      if (asker?.email && asker.emailVerified && env.RESEND_API_KEY) {
        await sendEmail(env, asker.email, {
          subject: 'Your question has been answered · Read Quran',
          text: `Assalamu alaikum${asker.profile?.name ? ` ${asker.profile.name}` : ''},\n\nA mufti has answered your question "${after.title}". Open Read Quran › Ask a Mufti to read or hear the answer.\n\nRead Quran`,
          html: `<p>Assalamu alaikum${asker.profile?.name ? ` ${asker.profile.name.replace(/[<>&"]/g, '')}` : ''},</p><p>A mufti has answered your question. Open <b>Read Quran › Ask a Mufti</b> to read or hear the answer.</p><p>Read Quran</p>`,
        }).catch(() => {});
      }
      return thread(after, 'mufti');
    }
    if (action === 'share' && method === 'POST') {
      if (role !== 'asker') throw fail('only the asker can choose this', 403);
      return json({ question: { ...(await desk.setShare(id, Boolean(body.share))), uid: undefined } }, 200, headers);
    }
    if (action === 'close' && method === 'POST') {
      if (role !== 'asker' && role !== 'admin') throw fail('only the asker can close a question', 403);
      if (role === 'admin') await log('question.close', id, { title: q.title });
      return json({ question: { ...(await desk.close(id)), uid: undefined } }, 200, headers);
    }
  }

  // ---- Admin: muftis and all questions ----
  if (path.startsWith('/admin/')) {
    if (!admin) throw fail('only the admin can do this', 403);
    const area = ['muftis', 'users', 'backups', 'questions'].find((a) => path.startsWith(`/admin/${a}`)) || 'super';
    if (area === 'super' ? access.role !== 'super' : !can(area)) throw fail(area === 'super' ? 'only a super admin can do this' : `you do not have access to ${area}; ask a super admin`, 403);
    if (path === '/admin/muftis' && method === 'GET') {
      const list = [];
      for (const m of await desk.muftis({})) { const a = await store(`user:${m.uid}`).get('account'); list.push({ ...m, email: a?.email || '' }); }
      return json({ muftis: list }, 200, headers);
    }
    if (path === '/admin/muftis' && method === 'POST') {
      const email = normEmail(body.email);
      if (!email) throw fail('enter the mufti\'s email address');
      const data = cleanMufti(body);
      let muftiUid = await store(`email:${email}`).get('uid');
      let existing = Boolean(muftiUid && (await store(`user:${muftiUid}`).get('account')));
      let password = null;
      if (!existing) { // a new account, with a password to give the mufti once
        muftiUid = rid(16);
        password = tempPassword();
        await store(`user:${muftiUid}`).put('account', {
          email, emailVerified: true, pw: await hashPassword(password), mustChange: true, creds: {}, created: now,
          profile: { name: data.name, photo: null, goals: { dailyAyat: 0, memorise: '', reciter: '' }, location: null },
        });
        await store(`email:${email}`).put('uid', muftiUid);
      } else if (await desk.mufti(muftiUid)) throw fail('this email is already a mufti; edit them in the list', 409);
      const m = await desk.saveMufti(muftiUid, { ...data, verifiedBy: account.email, verifiedAt: now }, true, now);
      await log('mufti.add', muftiUid, { name: data.name, email, newAccount: !existing });
      return json({ mufti: { ...m, email }, existing, password }, 200, headers);
    }
    const mm = path.match(/^\/admin\/muftis\/([A-Za-z0-9_-]+)(?:\/(password))?$/);
    if (mm) {
      const [, muftiUid, action] = mm;
      const m = await desk.mufti(muftiUid);
      if (!m) throw fail('no such mufti', 404);
      if (!action && method === 'PUT') {
        const data = body.name !== undefined ? cleanMufti(body) : m;
        const saved = await desk.saveMufti(muftiUid, { ...m, ...data, verifiedBy: account.email, verifiedAt: now, uid: undefined, active: undefined, created: undefined },
          body.active !== undefined ? Boolean(body.active) : m.active, now);
        await log(saved.active === m.active ? 'mufti.edit' : saved.active ? 'mufti.activate' : 'mufti.deactivate', muftiUid, { name: saved.name });
        return json({ mufti: saved }, 200, headers);
      }
      if (action === 'password' && method === 'POST') {
        const u = store(`user:${muftiUid}`);
        const a = await u.get('account');
        if (!a) throw fail('this account no longer exists', 404);
        const password = tempPassword();
        a.pw = await hashPassword(password); a.mustChange = true; delete a.lockUntil; a.fails = 0;
        await u.put('account', a);
        await log('mufti.password', muftiUid, { name: m.name });
        return json({ password }, 200, headers);
      }
    }
    // Users: the list, one user's data (for their request), disabling an account.
    if (path === '/admin/users' && method === 'GET') {
      const u = new URL(request.url).searchParams;
      return json(await desk.users({ q: u.get('q') || '', offset: Number(u.get('offset')) || 0 }), 200, headers);
    }
    const um = path.match(/^\/admin\/users\/([A-Za-z0-9_-]+)(?:\/(disable))?$/);
    if (um) {
      const [, who, action] = um;
      if (!action && method === 'GET') {
        const data = await exportUser(env, who);
        if (!data) throw fail('this account no longer exists', 404);
        await log('user.export', who);
        return json(data, 200, headers);
      }
      if (action === 'disable' && method === 'POST') {
        if (who === uid) throw fail('you cannot disable your own account');
        const u = store(`user:${who}`);
        const a = await u.get('account');
        if (!a) throw fail('this account no longer exists', 404);
        a.disabled = Boolean(body.disabled);
        await u.put('account', a);
        await log(a.disabled ? 'user.disable' : 'user.enable', who);
        return json({ user: await desk.setDisabled(who, a.disabled) }, 200, headers);
      }
    }
    // Backups: the list and the last outcome, one now, a download, a restore of what is missing.
    if (path === '/admin/backups' && method === 'GET') {
      return json({ backups: await listBackups(env), last: await desk.getMeta('lastBackup'), r2: Boolean(files) }, 200, headers);
    }
    if (path === '/admin/backups' && method === 'POST') {
      const r = await runBackup(env, now);
      if (!r.ok) throw fail(r.error, 503);
      await log('backup.now', r.name || '');
      return json(r, 200, headers);
    }
    if (path === '/admin/backups/file' && method === 'GET') {
      const name = new URL(request.url).searchParams.get('name') || '';
      if (!/^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(name) || !files) throw fail('no such backup', 404);
      const obj = await files.get(PREFIX + name);
      if (!obj) throw fail('no such backup', 404);
      await log('backup.download', name);
      return new Response(obj.body, { headers: { ...headers, 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="quran-recite-${name}"` } });
    }
    if (path === '/admin/backups/restore' && method === 'POST') {
      if (body.confirm !== 'RESTORE') throw fail('type RESTORE to confirm');
      const restored = await restoreBackup(env, String(body.name || ''));
      await log('backup.restore', String(body.name || ''), restored);
      return json({ restored }, 200, headers);
    }
    if (path === '/admin/questions' && method === 'GET') {
      const status = new URL(request.url).searchParams.get('status') || '';
      return json({ questions: await desk.everything(['open', 'taken', 'answered', 'closed'].includes(status) ? status : '') }, 200, headers);
    }

    // ---- Super admins: the team and the history log ----
    const person = async (who) => { const a = await store(`user:${who}`).get('account'); return { name: a?.profile?.name || '', email: a?.email || '' }; };
    if (path === '/admin/staff' && method === 'GET') {
      const fixed = [];
      for (const id of listOf(env.ADMIN_IDS)) fixed.push({ uid: id, role: 'super', perms: [...PERMS], fixed: true, ...(await person(id)) });
      for (const e of listOf(env.ADMIN_EMAILS)) { const id = await store(`email:${normEmail(e)}`).get('uid'); if (id && !fixed.some((f) => f.uid === id)) fixed.push({ uid: id, role: 'super', perms: [...PERMS], fixed: true, ...(await person(id)) }); }
      const added = [];
      for (const st of await desk.staff()) added.push({ ...st, fixed: false, ...(await person(st.uid)) });
      return json({ staff: [...fixed, ...added], perms: PERMS, maxSupers: MAX_SUPERS, supers: fixedSuperCount(env) + (await desk.superCount()) }, 200, headers);
    }
    const cleanRole = (b) => {
      const role = b.role === 'super' ? 'super' : 'admin';
      const perms = role === 'super' ? [...PERMS] : (Array.isArray(b.perms) ? b.perms : []).filter((x) => PERMS.includes(x));
      if (role === 'admin' && !perms.length) throw fail('tick at least one area this admin may use');
      return { role, perms };
    };
    const roomForSuper = async () => { if (fixedSuperCount(env) + (await desk.superCount()) >= MAX_SUPERS) throw fail(`there can be at most ${MAX_SUPERS} super admins`, 409); };
    if (path === '/admin/staff' && method === 'POST') {
      const email = normEmail(body.email);
      if (!email) throw fail('enter the email they signed up with');
      const who = await store(`email:${email}`).get('uid');
      if (!who || !(await store(`user:${who}`).get('account'))) throw fail('no Read Quran account uses this email; ask them to sign up in the app first', 404);
      if ((await accessOf(env, await store(`user:${who}`).get('account'), who, desk)).role) throw fail('this account is already on the team; change it in the list', 409);
      const { role, perms } = cleanRole(body);
      if (role === 'super') await roomForSuper();
      const st = await desk.saveStaff(who, role, perms, uid, now);
      await log('staff.add', who, { email, role, perms });
      return json({ member: { ...st, fixed: false, ...(await person(who)) } }, 200, headers);
    }
    const sm = path.match(/^\/admin\/staff\/([A-Za-z0-9_-]+)$/);
    if (sm) {
      const who = sm[1];
      const st = await desk.staffOf(who);
      if (!st) throw fail(listOf(env.ADMIN_IDS).includes(who) ? 'this super admin is set in GitHub (ADMIN_IDS) and cannot be changed here' : 'not on the team', 404);
      if (who === uid) throw fail('another super admin has to change your own role');
      if (method === 'PUT') {
        const { role, perms } = cleanRole(body);
        if (role === 'super' && st.role !== 'super') await roomForSuper();
        const saved = await desk.saveStaff(who, role, perms, uid, now);
        await log('staff.change', who, { from: { role: st.role, perms: st.perms }, to: { role, perms } });
        return json({ member: { ...saved, fixed: false, ...(await person(who)) } }, 200, headers);
      }
      if (method === 'DELETE') {
        await desk.removeStaff(who);
        await log('staff.remove', who, { role: st.role });
        return json({ ok: true }, 200, headers);
      }
    }
    if (path === '/admin/history' && method === 'GET') {
      const u = new URL(request.url).searchParams;
      const kind = ['admin', 'mufti', 'security'].includes(u.get('kind')) ? u.get('kind') : '';
      return json({ entries: await desk.history({ before: Number(u.get('before')) || 0, kind, who: String(u.get('who') || '').slice(0, 40) }) }, 200, headers);
    }
  }
  return null;
}
