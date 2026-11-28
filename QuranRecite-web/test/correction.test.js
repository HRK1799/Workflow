// The correction log end to end on Quran Lab's probe cases: madd notes with the rule the engine page picks and its
// book reference; qalqalah only when the learner chooses it, marked experimental.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { correctionLog } from '../src/feedback/correction.js';

const vectors = JSON.parse(readFileSync(new URL('./fixtures/engine-vectors-747b7b4cff040efbd46b2ef709f9344c35771b109a4ca1bee1e52b65a5bd991c.json', import.meta.url)));
const table = JSON.parse(readFileSync(new URL('../public/tajweed-table.json', import.meta.url)));
const base = typeof vectors.calibration === 'string' ? JSON.parse(vectors.calibration) : vectors.calibration;
const byId = new Map(vectors.cases.map((c) => [c.id, c]));

function headsOf(id) {
  const h = byId.get(id).heads;
  const decoded = Object.fromEntries(Object.entries(h).map(([n, x]) => {
    const b = Buffer.from(x.float32le_base64, 'base64');
    return [n, { frames: x.frames, classes: x.classes, values: new Float32Array(b.buffer, b.byteOffset, b.length / 4) }];
  }));
  return { get: (n) => decoded[n] ?? null };
}
function calibrationWith(changes) {
  const c = structuredClone(base);
  for (const [path, v] of Object.entries(changes)) { const k = path.split('.'); let o = c; for (const x of k.slice(0, -1)) o = o[x]; o[k.at(-1)] = v; }
  return c;
}
const ref = (id) => ({ units: byId.get(id).input.units, words: byId.get(id).input.words });

test('a clean take of 112:1 has no entries, with madd checked', () => {
  const r = correctionLog({ heads: headsOf('c16_l64/Husary_112001'), calibration: base, context: 'c16_l64', ref: ref('c16_l64/Husary_112001'), table, surah: 112, ayah: 1 });
  assert.equal(r.madd, true);
  assert.deepEqual(r.entries, []);
});

test('madd notes cite the rule the engine page picks, with its page', () => {
  const r = correctionLog({
    heads: headsOf('c16_l64/Husary_001001'), calibration: calibrationWith({ 'contexts.c16_l64.madd.preset_cuts.strict.fixed2.2|4': 0.5 }),
    context: 'c16_l64', ref: ref('c16_l64/Husary_001001'), table, surah: 1, ayah: 1,
  });
  const madd = r.entries.filter((e) => /madd/.test(e.what));
  assert.ok(madd.length >= 1, 'at least one madd note');
  for (const e of madd) {
    assert.match(e.detail, /about 4 counts where the ayah has 2\./);
    assert.equal(e.cite.name_en, table.citations.R180_TABEEI.name_en);
    assert.ok(e.cite.row && e.cite.statusWords);
  }
});

test('qalqalah shows only when chosen, experimental, with its reference', () => {
  const args = { heads: headsOf('c16_l64/Husary_112001'), calibration: calibrationWith({ 'contexts.c16_l64.qalqalah.preset_tau.strict': 0.99 }), context: 'c16_l64', ref: ref('c16_l64/Husary_112001'), table, surah: 112, ayah: 1 };
  assert.equal(correctionLog(args).entries.filter((e) => /qalqalah/.test(e.what)).length, 0);
  const q = correctionLog({ ...args, qalqalah: true }).entries.filter((e) => /qalqalah/.test(e.what));
  assert.equal(q.length, 1);
  assert.equal(q[0].experimental, true);
  assert.equal(q[0].cite.name_en, table.citations.R201_QALQALAH_KUBRA.name_en);
});

test('without the table, madd is left out and said so', () => {
  const r = correctionLog({ heads: headsOf('c16_l64/Husary_112001'), calibration: base, context: 'c16_l64', ref: ref('c16_l64/Husary_112001'), table: null, surah: 112, ayah: 1 });
  assert.equal(r.madd, false);
});
