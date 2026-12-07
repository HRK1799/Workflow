import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageOf, cardData, encodeCard, decodeCard, cardUrl, cardHasDetails, telHref } from '../src/emergency.js';

const now = new Date(2026, 11, 6);
const p = {
  name: 'Haroon Ahmed', bloodGroup: 'O+', dob: '1995-12-07', phone: '+92 300 1234567', place: 'Karachi',
  medical: 'Allergic to penicillin', emergency: { name: 'Ali', relation: 'Brother', phone: '+92 321 7654321' },
};

test('age in whole years, the day before and on the birthday', () => {
  assert.equal(ageOf('1995-12-07', now), 30);
  assert.equal(ageOf('1995-12-06', now), 31);
  assert.equal(ageOf('', now), null);
  assert.equal(ageOf('2030-01-01', now), null);
});

test('the default card shows name, blood group, emergency contact and medical notes only', () => {
  const d = cardData(p, now);
  assert.deepEqual(d, { v: 1, n: 'Haroon Ahmed', b: 'O+', e: { n: 'Ali', r: 'Brother', p: '+92 321 7654321' }, m: 'Allergic to penicillin' });
  assert.ok(cardHasDetails(d));
});

test('chosen fields only; empty ones left out', () => {
  const d = cardData({ ...p, medical: '', card: { name: true, age: true, phone: true, place: true, medical: true } }, now);
  assert.deepEqual(d, { v: 1, n: 'Haroon Ahmed', a: 30, y: 2026, p: '+92 300 1234567', l: 'Karachi' });
  assert.equal(cardHasDetails(cardData({ name: 'X' }, now)), false);
});

test('round trip through the address, Arabic and Urdu text too', () => {
  const d = cardData({ ...p, name: 'ہارون احمد', medical: 'ذیابیطس' }, now);
  const url = cardUrl(d, 'https://hrk1799.github.io/Workflow/');
  assert.match(url, /^https:\/\/hrk1799\.github\.io\/Workflow\/card\.html#[A-Za-z0-9_-]+$/);
  const back = decodeCard(new URL(url).hash);
  assert.equal(back.n, 'ہارون احمد'); assert.equal(back.m, 'ذیابیطس'); assert.equal(back.b, 'O+'); assert.equal(back.e.p, '+92 321 7654321');
});

test('a default card fits easily in a QR code', () => {
  assert.ok(cardUrl(cardData(p, now), 'https://hrk1799.github.io/Workflow/').length < 300);
});

test('anything else is not a card, and odd values are dropped', () => {
  assert.equal(decodeCard(''), null);
  assert.equal(decodeCard('#not-base64!'), null);
  assert.equal(decodeCard(`#${encodeCard({ v: 2, n: 'x' })}`), null);
  const d = decodeCard(`#${encodeCard({ v: 1, n: 'x'.repeat(500), b: 'Z+', a: -3, e: 'no' })}`);
  assert.equal(d.n.length, 60); assert.equal(d.b, ''); assert.equal(d.a, undefined); assert.equal(d.e, undefined);
});

test('tel links keep digits and +', () => { assert.equal(telHref('+92 (300) 123-4567'), 'tel:+923001234567'); });
