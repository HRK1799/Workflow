// Quran Recite push server (Cloudflare Worker + Durable Objects). The app sends each phone's next reminders (time,
// title, text; never a location) and its push subscription; a Durable Object per phone sets an alarm for the next
// one and sends it as an encrypted Web Push. The VAPID key pair is made on first use and kept in a Durable Object.
import { DurableObject } from 'cloudflare:workers';
import { generateVapidKeys, sendPush } from './webpush.js';

const SUBJECT = 'https://hrk1799.github.io/Workflow/';
const MAX_ITEMS = 200;
const MAX_AHEAD_MS = 7 * 24 * 3600000;

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  return allowed.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } : null;
}
const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'content-type': 'application/json' } });

async function idFor(endpoint) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Checks and trims what the app sent. */
export function cleanSchedule(body, now = Date.now()) {
  const sub = body?.subscription;
  if (!sub?.endpoint?.startsWith('https://') || !sub?.keys?.p256dh || !sub?.keys?.auth) throw new Error('a push subscription is needed');
  const items = (Array.isArray(body.reminders) ? body.reminders : [])
    .filter((r) => Number.isFinite(r.at) && r.at > now - 60000 && r.at < now + MAX_AHEAD_MS)
    .slice(0, MAX_ITEMS)
    .map((r) => ({ at: r.at, title: String(r.title ?? '').slice(0, 80), body: String(r.body ?? '').slice(0, 200), tag: String(r.tag ?? '').slice(0, 80), kind: r.kind === 'water' ? 'water' : 'salat', level: ['easy', 'medium', 'hard'].includes(r.level) ? r.level : 'easy', prayer: r.prayer ? String(r.prayer).slice(0, 12) : undefined }))
    .sort((a, b) => a.at - b.at);
  return { subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, items };
}

export default {
  async fetch(request, env) {
    const headers = cors(request.headers.get('origin') || '', env);
    if (!headers) return new Response('origin not allowed', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const path = new URL(request.url).pathname;
    try {
      if (path === '/vapid' && request.method === 'GET') {
        const keys = env.PHONES.get(env.PHONES.idFromName('vapid-keys'));
        return json({ publicKey: await keys.vapidPublicKey() }, 200, headers);
      }
      if (path === '/schedule' && request.method === 'POST') {
        const { subscription, items } = cleanSchedule(await request.json());
        const phone = env.PHONES.get(env.PHONES.idFromName(await idFor(subscription.endpoint)));
        await phone.setSchedule(subscription, items);
        return json({ ok: true, scheduled: items.length, next: items[0]?.at ?? null }, 200, headers);
      }
      if (path === '/unsubscribe' && request.method === 'POST') {
        const { endpoint } = await request.json();
        await env.PHONES.get(env.PHONES.idFromName(await idFor(String(endpoint)))).clear();
        return json({ ok: true }, 200, headers);
      }
      return json({ error: 'not found' }, 404, headers);
    } catch (e) {
      return json({ error: e.message }, 400, headers);
    }
  },
};

export class Phone extends DurableObject {
  /** The one VAPID key pair (kept in the 'vapid-keys' object). */
  async vapid() {
    let v = await this.ctx.storage.get('vapid');
    if (!v) { v = await generateVapidKeys(); await this.ctx.storage.put('vapid', v); }
    return v;
  }
  async vapidPublicKey() { return (await this.vapid()).publicKey; }

  async setSchedule(subscription, items) {
    await this.ctx.storage.put({ subscription, items });
    if (items.length) await this.ctx.storage.setAlarm(items[0].at);
    else await this.ctx.storage.deleteAlarm();
  }

  async clear() {
    await this.ctx.storage.deleteAll();
  }

  async alarm() {
    const subscription = await this.ctx.storage.get('subscription');
    let items = (await this.ctx.storage.get('items')) ?? [];
    if (!subscription) return;
    const now = Date.now();
    const due = items.filter((r) => r.at <= now + 30000);
    items = items.filter((r) => r.at > now + 30000);
    const vapid = await this.env.PHONES.get(this.env.PHONES.idFromName('vapid-keys')).vapid();
    for (const r of due) {
      if (now - r.at > 15 * 60000) continue; // too late to be useful
      const status = await sendPush(subscription, JSON.stringify(r), vapid, SUBJECT);
      if (status === 404 || status === 410) { await this.clear(); return; }
    }
    await this.ctx.storage.put('items', items);
    if (items.length) await this.ctx.storage.setAlarm(items[0].at);
  }
}
