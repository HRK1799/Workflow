import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifySignature, premiumFromEvent, isPremium, newer } from '../src/billing.js';

const SECRET = 'test-webhook-secret';
const sign = (body, secret = SECRET) => createHmac('sha256', secret).update(body).digest('hex');
const NOW = Date.parse('2026-12-03T12:00:00Z');

const event = (name, attrs = {}, extra = {}) => ({
  meta: { event_name: name, custom_data: { user_id: 'AbCdEfGh12345678' }, ...extra.meta },
  data: { type: 'subscriptions', id: '1', attributes: { store_id: 42, status: 'active', variant_name: 'Yearly',
    renews_at: '2027-12-03T12:00:00.000000Z', ends_at: null, updated_at: '2026-12-03T12:00:00.000000Z',
    urls: { customer_portal: 'https://example.lemonsqueezy.com/billing?x=1' }, test_mode: true, ...attrs }, ...extra.data },
});

test('the webhook signature is checked against the raw body', async () => {
  const body = JSON.stringify(event('subscription_created'));
  assert.equal(await verifySignature(SECRET, body, sign(body)), true);
  assert.equal(await verifySignature(SECRET, body, sign(body).toUpperCase()), true);
  assert.equal(await verifySignature(SECRET, `${body} `, sign(body)), false, 'a changed body');
  assert.equal(await verifySignature(SECRET, body, sign(body, 'other')), false, 'another secret');
  assert.equal(await verifySignature(SECRET, body, ''), false, 'no signature');
  assert.equal(await verifySignature('', body, sign(body, '')), false, 'no secret configured');
});

test('a subscription event marks the account named in custom data', () => {
  const r = premiumFromEvent(event('subscription_created'), '42');
  assert.equal(r.uid, 'AbCdEfGh12345678');
  assert.equal(r.premium.status, 'active');
  assert.equal(r.premium.plan, 'Yearly');
  assert.equal(r.premium.renewsAt, Date.parse('2027-12-03T12:00:00Z'));
  assert.equal(r.premium.portal, 'https://example.lemonsqueezy.com/billing?x=1');
  assert.equal(isPremium(r.premium, NOW), true);
});

test('donations, other stores, invoices and purchases without an account change nothing', () => {
  assert.equal(premiumFromEvent(event('order_created'), '42'), null);
  assert.equal(premiumFromEvent(event('subscription_created'), '7'), null);
  assert.equal(premiumFromEvent(event('subscription_payment_success', {}, { data: { type: 'subscription-invoices' } }), '42'), null);
  assert.equal(premiumFromEvent(event('subscription_created', {}, { meta: { custom_data: {} } }), '42'), null);
  assert.equal(premiumFromEvent(event('subscription_created', {}, { meta: { custom_data: { user_id: '../x' } } }), '42'), null);
  assert.equal(premiumFromEvent(event('subscription_created', { urls: { customer_portal: 'javascript:alert(1)' } }), '42').premium.portal, null);
});

test('Premium lasts to the end of a cancelled period, and ends when expired', () => {
  const cancelled = premiumFromEvent(event('subscription_cancelled', { status: 'cancelled', ends_at: '2027-01-03T12:00:00Z' })).premium;
  assert.equal(isPremium(cancelled, NOW), true);
  assert.equal(isPremium(cancelled, Date.parse('2027-01-04T00:00:00Z')), false);
  assert.equal(isPremium(premiumFromEvent(event('subscription_expired', { status: 'expired' })).premium, NOW), false);
  assert.equal(isPremium(premiumFromEvent(event('subscription_updated', { status: 'past_due' })).premium, NOW), true);
  assert.equal(isPremium(premiumFromEvent(event('subscription_updated', { status: 'unpaid' })).premium, NOW), false);
  assert.equal(isPremium(undefined, NOW), false);
});

test('an older event arriving late does not undo a newer one', () => {
  const later = { status: 'expired', updatedAt: 2 };
  const earlier = { status: 'active', updatedAt: 1 };
  assert.equal(newer(later, earlier), later);
  assert.equal(newer(earlier, later), later);
  assert.equal(newer(undefined, earlier), earlier);
});
