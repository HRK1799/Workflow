// Backups: every night (the cron in wrangler.toml), and when the admin asks, everything the server keeps about
// users is written to the R2 bucket as one compressed file, backups/YYYY-MM-DD.json.gz: each account with its synced
// data, every table of the desk (users, questions, messages, muftis, uploads) and the masjid directory. Backups older than KEEP_DAYS are
// deleted. Voice notes and files are already in R2 and are not copied again. A restore puts back what is missing
// (an account, a question) and never overwrites what is there now.
import { deskClient } from './qa.js';
import { bookClient } from './book.js';
import { directoryClient } from './masjid.js';

export const KEEP_DAYS = 30;
export const PREFIX = 'backups/';
const accountsOf = (env) => (name) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(name));

async function gzip(text) {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}
async function gunzip(body) {
  return new Response(body.pipeThrough(new DecompressionStream('gzip'))).text();
}
export const backupName = (now) => `${PREFIX}${new Date(now).toISOString().slice(0, 10)}.json.gz`;

/** Makes a backup now. Returns { ok, name, size, accounts } or { ok: false, error }; the outcome is kept for the desk. */
export async function runBackup(env, now = Date.now()) {
  const desk = deskClient(env);
  const done = async (r) => { await desk?.setMeta('lastBackup', { ...r, at: now }); return r; };
  try {
    if (!env.FILES) return done({ ok: false, error: 'R2 is not switched on yet, so there is nowhere to keep backups' });
    if (!desk) return done({ ok: false, error: 'the desk is not set up' });
    const store = accountsOf(env);
    const tables = await desk.dump();
    const accounts = [];
    for (const u of tables.users) {
      const s = store(`user:${u.uid}`);
      const account = await s.get('account');
      if (account) accounts.push({ uid: u.uid, account, sync: (await s.get('sync')) ?? null });
    }
    const name = backupName(now);
    const data = await gzip(JSON.stringify({ version: 1, at: now, accounts, desk: tables, masjids: (await directoryClient(env)?.dump()) ?? null, books: await dumpBooks(env) }));
    await env.FILES.put(name, data, { httpMetadata: { contentType: 'application/gzip' }, customMetadata: { accounts: String(accounts.length) } });
    // Keep the last KEEP_DAYS days.
    const old = (await env.FILES.list({ prefix: PREFIX })).objects.filter((o) => o.uploaded.getTime() < now - KEEP_DAYS * 86400000);
    for (const o of old) await env.FILES.delete(o.key);
    return done({ ok: true, name, size: data.byteLength, accounts: accounts.length, questions: tables.q.length });
  } catch (e) {
    return done({ ok: false, error: e.message });
  }
}

/** Every masjid's accounts, by masjid id. */
async function dumpBooks(env) {
  const out = {};
  for (const mid of (await directoryClient(env)?.books()) ?? []) out[mid] = await bookClient(env, mid).dump();
  return out;
}
async function entriesOf(env, uid) {
  const out = {};
  for (const mid of (await directoryClient(env)?.bookkeeper(uid)) ?? []) out[mid] = await bookClient(env, mid).exportUser(uid);
  return out;
}

/** The backups kept, newest first. */
export async function listBackups(env) {
  if (!env.FILES) return [];
  const list = (await env.FILES.list({ prefix: PREFIX, include: ['customMetadata'] })).objects;
  return list.map((o) => ({ name: o.key.slice(PREFIX.length), size: o.size, uploaded: o.uploaded.getTime(), accounts: Number(o.customMetadata?.accounts ?? 0) }))
    .sort((a, b) => b.uploaded - a.uploaded);
}

/** Puts back from a backup whatever is missing now. Returns what was put back. */
export async function restoreBackup(env, name) {
  if (!env.FILES) throw Object.assign(new Error('R2 is not switched on'), { status: 503 });
  if (!/^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(name)) throw Object.assign(new Error('choose a backup from the list'), { status: 400 });
  const obj = await env.FILES.get(PREFIX + name);
  if (!obj) throw Object.assign(new Error('that backup is not there any more'), { status: 404 });
  const b = JSON.parse(await gunzip(obj.body));
  if (b.version !== 1) throw Object.assign(new Error('this backup is from a version this server cannot read'), { status: 400 });
  const store = accountsOf(env);
  let accounts = 0;
  for (const { uid, account, sync } of b.accounts ?? []) {
    const s = store(`user:${uid}`);
    if (await s.get('account')) continue; // here now: kept as it is
    await s.put('account', account);
    if (sync) await s.put('sync', sync);
    if (account.email && !(await store(`email:${account.email}`).get('uid'))) await store(`email:${account.email}`).put('uid', uid);
    for (const credId of Object.keys(account.creds ?? {})) if (!(await store(`cred:${credId}`).get('uid'))) await store(`cred:${credId}`).put('uid', uid);
    accounts += 1;
  }
  const rows = await deskClient(env).restore(b.desk);
  const masjids = b.masjids ? (await directoryClient(env)?.restore(b.masjids)) ?? 0 : 0;
  let books = 0;
  for (const [mid, d] of Object.entries(b.books ?? {})) if (/^m[a-z0-9]{9}$/.test(mid) && env.MASJID && await bookClient(env, mid).restore(d)) books += 1;
  return { accounts, ...rows, masjids, books };
}

/** What the admin may download about one user (their data request): never the password hash or a code. */
export async function exportUser(env, uid) {
  const s = accountsOf(env)(`user:${uid}`);
  const account = await s.get('account');
  if (!account) return null;
  const { pw, code, creds, fails, lockUntil, ...rest } = account;
  return {
    exported: new Date().toISOString(), id: uid, account: { ...rest, hasPassword: Boolean(pw), passkeys: Object.keys(creds ?? {}).length },
    synced: (await s.get('sync')) ?? null, questions: await deskClient(env).exportUser(uid),
    masjids: (await directoryClient(env)?.exportUser(uid)) ?? null,
    masjidAccounts: await entriesOf(env, uid),
    history: await deskClient(env).history({ who: uid, limit: 200 }),
  };
}
