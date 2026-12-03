// Premium (a supporter subscription) through Lemon Squeezy. The app opens Lemon Squeezy's checkout with the account's
// id as custom data; Lemon Squeezy then calls /billing/webhook, signed with the webhook's secret (HMAC-SHA-256 of the
// raw body, hex, in X-Signature), and the account is marked Premium until the subscription ends. Card details and
// email addresses stay with Lemon Squeezy: only the status, dates, plan name and the "manage" link are kept here.
const enc = new TextEncoder();

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** True when `signature` (hex) is the HMAC-SHA-256 of `rawBody` with `secret`; compared in constant time. */
export async function verifySignature(secret, rawBody, signature) {
  if (!secret || !signature) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, enc.encode(rawBody)));
  const got = String(signature).trim().toLowerCase();
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i += 1) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

const SUBSCRIPTION_EVENTS = new Set(['subscription_created', 'subscription_updated', 'subscription_cancelled',
  'subscription_resumed', 'subscription_expired', 'subscription_paused', 'subscription_unpaused',
  'subscription_payment_success', 'subscription_payment_failed', 'subscription_payment_recovered']);

const time = (s) => { const t = Date.parse(s ?? ''); return Number.isFinite(t) ? t : null; };

/**
 * What a webhook event means for an account: { uid, premium } for a subscription event that names an account, else
 * null (a donation, or a purchase made without signing in). storeId: when set, events of other stores are ignored.
 */
export function premiumFromEvent(event, storeId) {
  const name = event?.meta?.event_name;
  const uid = event?.meta?.custom_data?.user_id;
  const a = event?.data?.attributes;
  if (!SUBSCRIPTION_EVENTS.has(name) || typeof uid !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(uid) || !a) return null;
  // Payment events carry an invoice, not the subscription: they only confirm that it is still paid.
  if (event.data.type !== 'subscriptions') return null;
  if (storeId && String(a.store_id) !== String(storeId)) return null;
  return { uid, premium: {
    status: String(a.status ?? ''),
    plan: String(a.variant_name ?? a.product_name ?? '').slice(0, 60),
    renewsAt: time(a.renews_at),
    endsAt: time(a.ends_at),
    portal: /^https:\/\//.test(a.urls?.customer_portal ?? '') ? a.urls.customer_portal : null,
    test: Boolean(a.test_mode),
    updatedAt: time(a.updated_at) ?? 0,
  } };
}

/** Whether a stored premium record gives Premium now: active, on trial, a payment being retried, or cancelled but paid to its end. */
export function isPremium(p, now = Date.now()) {
  if (!p) return false;
  if (['active', 'on_trial', 'past_due'].includes(p.status)) return true;
  if (p.status === 'cancelled') return Boolean(p.endsAt && p.endsAt > now);
  return false;
}

/** The newer of two records (webhooks can arrive out of order). */
export const newer = (old, next) => (old && old.updatedAt > next.updatedAt ? old : next);
