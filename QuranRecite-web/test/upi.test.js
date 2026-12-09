import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validUpi, upiLink, inPlayApp } from '../src/support.js';

test('UPI IDs', () => {
  for (const ok of ['haroon@okhdfcbank', 'h.khan-1@ybl', '9876543210@paytm']) assert.ok(validUpi(ok), ok);
  for (const bad of ['', 'haroon', '@ybl', 'a b@ybl', 'x@1bank', 'x@ybl@ok']) assert.equal(validUpi(bad), false, bad);
});

test('the upi://pay link, with and without an amount', () => {
  assert.equal(upiLink({ id: 'haroon@ybl', name: 'Quran Recite', amount: 101 }),
    'upi://pay?pa=haroon%40ybl&pn=Quran%20Recite&am=101.00&cu=INR&tn=Donation%20to%20Quran%20Recite');
  assert.equal(upiLink({ id: 'haroon@ybl', name: 'Haroon & Co' }), 'upi://pay?pa=haroon%40ybl&pn=Haroon%20%26%20Co&cu=INR&tn=Donation%20to%20Quran%20Recite');
  assert.equal(upiLink({ id: 'haroon@ybl', name: 'X', amount: 0 }).includes('am='), false);
  assert.equal(upiLink({ id: 'haroon@ybl', name: 'X', amount: 2.5 }).includes('am='), false);
  assert.equal(upiLink({ id: 'not-an-id', name: 'X' }), '');
});

test('the Google Play app is recognised from its referrer, and remembered for the visit', () => {
  const mem = new Map(); const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(inPlayApp({ referrer: 'https://google.com' }, storage), false);
  assert.equal(inPlayApp({ referrer: 'android-app://io.github.hrk1799.quranrecite/' }, storage), true);
  assert.equal(inPlayApp({ referrer: '' }, storage), true);
});
