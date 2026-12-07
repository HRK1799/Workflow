// Email accounts: passwords (PBKDF2-SHA-256, a random salt each; only the hash is kept), 6-digit codes sent by email
// to verify an address or reset a password (only a hash of the code is kept, for 15 minutes and 5 tries), sign-in
// limits, and the emails themselves (Resend's API: RESEND_API_KEY and EMAIL_FROM, set as the server's secrets).
import { b64u, fromB64u } from './webpush.js';

const enc = new TextEncoder();
export const ITERATIONS = 100_000; // the most Cloudflare Workers allow for PBKDF2
export const CODE_MS = 15 * 60000;
export const CODE_TRIES = 5;
export const RESEND_GAP_MS = 60000;
export const LOGIN_FAILS = 10; // then sign-in with a password waits LOCK_MS
export const LOCK_MS = 15 * 60000;

/** An email address in one form ("  A@B.com " → "a@b.com"), or '' when it is not an address. */
export function normEmail(s) {
  const e = String(s ?? '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : '';
}

/** Why a password is not accepted, or '' when it is. */
export function passwordProblem(p) {
  const s = String(p ?? '');
  if (s.length < 8) return 'the password needs at least 8 characters';
  if (s.length > 200) return 'the password is too long';
  if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s)) return 'the password needs letters and at least one number';
  return '';
}

async function pbkdf2(password, salt, iterations) {
  const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, k, 256));
}
export async function hashPassword(password, iterations = ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64u(salt), hash: b64u(await pbkdf2(password, salt, iterations)), iter: iterations };
}
const same = (a, b) => a.length === b.length && a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0; // in constant time
export async function checkPassword(password, pw) {
  if (!pw?.salt || !pw?.hash) return false;
  return same(await pbkdf2(String(password ?? ''), fromB64u(pw.salt), pw.iter || ITERATIONS), fromB64u(pw.hash));
}

const sha = async (s) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
/** A new 6-digit code, and what is kept of it ({ hash, exp, tries, purpose, sent }). */
export async function newCode(uid, purpose, now = Date.now()) {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const code = String(n).padStart(6, '0');
  return { code, kept: { hash: await sha(`${uid}:${purpose}:${code}`), exp: now + CODE_MS, tries: 0, purpose, sent: now } };
}
/** Checks a code against what was kept: 'ok', 'wrong' (counts a try), 'expired' or 'none'. */
export async function checkCode(kept, uid, purpose, code, now = Date.now()) {
  if (!kept || kept.purpose !== purpose) return 'none';
  if (kept.exp < now || kept.tries >= CODE_TRIES) return 'expired';
  const c = String(code ?? '').replace(/\D/g, '');
  return (await sha(`${uid}:${purpose}:${c}`)) === kept.hash ? 'ok' : 'wrong';
}

/** The email for a code (plain text and simple HTML). purpose: 'verify' or 'reset'. */
export function codeEmail(code, purpose, name = '') {
  const what = purpose === 'reset' ? 'reset your Quran Recite password' : 'verify your email for Quran Recite';
  const subject = purpose === 'reset' ? `${code} is your Quran Recite password reset code` : `${code} is your Quran Recite verification code`;
  const hello = name ? `Assalamu alaikum ${name},` : 'Assalamu alaikum,';
  const text = `${hello}\n\nYour code to ${what} is:\n\n${code}\n\nIt works for 15 minutes. If you did not ask for it, you can ignore this email.\n\nQuran Recite`;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#17261E"><p>${esc(hello)}</p><p>Your code to ${what} is:</p>`
    + `<p style="font-size:32px;font-weight:700;letter-spacing:8px;background:#E3F2EA;color:#1D6B45;padding:16px;text-align:center;border-radius:12px">${code}</p>`
    + '<p>It works for 15 minutes. If you did not ask for it, you can ignore this email.</p><p style="color:#5E6E65">Quran Recite</p></div>';
  return { subject, text, html };
}

/** Sends an email with Resend. Throws a message the app can show when email is not set up or the send fails. */
export async function sendEmail(env, to, { subject, text, html }, fetchFn = fetch) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw Object.assign(new Error('email is not set up on the server yet, so codes cannot be sent'), { status: 503 });
  const res = await fetchFn(env.RESEND_API_URL || 'https://api.resend.com/emails', { // the URL can be changed for a local test
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text, html }),
  });
  if (!res.ok) throw Object.assign(new Error('the email could not be sent, please try again in a minute'), { status: 502 });
}
