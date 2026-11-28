import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeStretch, resample, pitchShift, changeSpeed, applyEffect } from '../src/effects.js';

const RATE = 48000;
const sine = (hz, seconds) => {
  const x = new Float32Array(Math.round(RATE * seconds));
  for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE);
  return x;
};
/** The frequency of a steady tone, from its upward zero crossings in the middle half. */
const frequency = (x) => {
  const a = Math.floor(x.length / 4), b = Math.floor((3 * x.length) / 4);
  let n = 0;
  for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) n++;
  return (n * RATE) / (b - a);
};
const near = (a, b, rel) => assert.ok(Math.abs(a - b) <= b * rel, `${a} is not within ${rel * 100}% of ${b}`);

test('time stretch changes the length and keeps the pitch', () => {
  const x = sine(220, 2);
  for (const f of [0.75, 1.25, 1.5]) {
    const y = timeStretch(x, f, RATE);
    assert.equal(y.length, Math.ceil(x.length * f));
    near(frequency(y), 220, 0.03);
  }
});

test('resample changes the pitch and the length', () => {
  const y = resample(sine(220, 2), 2);
  assert.equal(y.length, RATE);
  near(frequency(y), 440, 0.02);
});

test('pitch shift keeps the length and moves the pitch by semitones', () => {
  const x = sine(220, 2);
  const up = pitchShift(x, 4, RATE);
  near(up.length, x.length, 0.01);
  near(frequency(up), 220 * 2 ** (4 / 12), 0.03);
  near(frequency(pitchShift(x, -4, RATE)), 220 * 2 ** (-4 / 12), 0.03);
});

test('speed keeps the pitch', () => {
  const x = sine(300, 2);
  const slow = changeSpeed(x, 0.75, RATE);
  near(slow.length, x.length / 0.75, 0.01);
  near(frequency(slow), 300, 0.03);
});

test('normal and echo leave the samples as they are', () => {
  const x = sine(200, 0.5);
  assert.equal(applyEffect(x, 'normal', RATE), x);
  assert.equal(applyEffect(x, 'echo', RATE), x);
});

test('modifyVoice changes pitch and speed together', async () => {
  const { modifyVoice } = await import('../src/effects.js');
  const x = sine(220, 2);
  const y = modifyVoice(x, { semitones: 7, speed: 0.8 }, RATE);
  near(y.length, x.length / 0.8, 0.01);
  near(frequency(y), 220 * 2 ** (7 / 12), 0.03);
  const z = modifyVoice(x, { semitones: -5, speed: 1.25 }, RATE);
  near(z.length, x.length / 1.25, 0.01);
  near(frequency(z), 220 * 2 ** (-5 / 12), 0.03);
  assert.notEqual(modifyVoice(x, {}, RATE), x); // a copy, never the take itself
});
