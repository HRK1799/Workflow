import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkoutUrl, premiumActive, premiumSummary, lookFor, iconFiles, THEMES } from '../src/support.js';

const NOW = Date.parse('2026-12-03T12:00:00Z');

test('a Premium checkout carries the account id; a missing link gives nothing', () => {
  const u = new URL(checkoutUrl('https://quranrecite.lemonsqueezy.com/buy/abc-123', { uid: 'AbCdEfGh12345678', name: 'Haroon' }));
  assert.equal(u.searchParams.get('checkout[custom][user_id]'), 'AbCdEfGh12345678');
  assert.equal(u.searchParams.get('checkout[name]'), 'Haroon');
  assert.equal(checkoutUrl('https://quranrecite.lemonsqueezy.com/buy/abc-123'), 'https://quranrecite.lemonsqueezy.com/buy/abc-123');
  assert.equal(checkoutUrl(''), '');
  assert.equal(checkoutUrl('javascript:alert(1)'), '');
});

test('Premium is on while active, and to the end of a cancelled period', () => {
  assert.equal(premiumActive({ active: true, status: 'active' }, NOW), true);
  assert.equal(premiumActive({ active: true, status: 'cancelled', endsAt: NOW + 1000 }, NOW), true);
  assert.equal(premiumActive({ active: true, status: 'cancelled', endsAt: NOW - 1000 }, NOW), false);
  assert.equal(premiumActive({ active: false }, NOW), false);
  assert.equal(premiumActive(null, NOW), false);
  assert.match(premiumSummary({ active: true, status: 'active', plan: 'Yearly', renewsAt: NOW + 86400000 }, NOW), /^Yearly · Renews on /);
  assert.match(premiumSummary({ active: true, status: 'cancelled', endsAt: NOW + 86400000 }, NOW), /stays on until/);
  assert.match(premiumSummary({ active: false, status: 'expired' }, NOW), /ended/);
  assert.equal(premiumSummary(null, NOW), '');
});

test('themes and icons apply only with Premium; the classic look is always there', () => {
  const premium = { active: true, status: 'active' };
  assert.deepEqual(lookFor({ theme: 'rose', icon: 'midnight' }, premium, NOW), { theme: 'rose', icon: 'midnight' });
  assert.deepEqual(lookFor({ theme: 'rose', icon: 'midnight' }, null, NOW), { theme: 'classic', icon: 'classic' });
  assert.deepEqual(lookFor({ theme: 'nope' }, premium, NOW), { theme: 'classic', icon: 'classic' });
  assert.equal(THEMES[0].id, 'classic');
  assert.deepEqual(iconFiles('classic'), { svg: 'icon.svg', touch: 'apple-touch-icon.png', manifest: 'manifest.webmanifest' });
  assert.equal(iconFiles('dusk').touch, 'icons/dusk-180.png');
  assert.equal(iconFiles('../x').svg, 'icon.svg');
});
