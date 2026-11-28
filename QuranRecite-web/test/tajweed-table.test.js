// The tajweed table against Quran Lab's engine vectors: for every ayah the vectors cover, the table's units hash,
// lengthening entries and geminate letters equal the case's input (which Quran Lab made from the same dataset).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ayahTajweed, fnv1a, citedRule, citation } from '../src/feedback/tajweed.js';

const table = JSON.parse(readFileSync(new URL('../public/tajweed-table.json', import.meta.url)));
const vectors = JSON.parse(readFileSync(new URL('./fixtures/engine-vectors-747b7b4cff040efbd46b2ef709f9344c35771b109a4ca1bee1e52b65a5bd991c.json', import.meta.url)));

test('the table covers all 6,236 ayat', () => {
  assert.equal(Object.keys(table.ayat).length, 6236);
});

const clean = vectors.cases.filter((c) => c.kind === 'clean' && c.context === 'c16_l64' && !c.calibration_changes?.length);
for (const c of clean) {
  test(`table equals the vectors' input for ${c.ayah.join(':')} (${c.clip})`, () => {
    const [s, a] = c.ayah;
    assert.equal(table.ayat[`${s}:${a}`].h, fnv1a(c.input.units), 'units hash');
    const t = ayahTajweed(table, s, a, c.input.units);
    assert.ok(t, 'the table matches the units');
    assert.deepEqual(t.lengthening.map(({ unit, class: cls, scoring }) => ({ unit, class: cls, scoring })), c.input.lengthening);
    assert.deepEqual(t.geminate, c.input.geminate);
  });
}

test('an ayah whose units differ from the table gets nothing', () => {
  assert.equal(ayahTajweed(table, 112, 1, [22, 33]), null);
});

test('the cited rule follows the engine page', () => {
  assert.equal(citedRule('madd', { item: { class: 'fixed2' }, entry: { rules: ['R134_LAM_JALALA_ALIF', 'R180_TABEEI'] } }), 'R180_TABEEI');
  assert.equal(citedRule('madd', { item: { class: 'muttasil' }, entry: { rules: ['R185_MUTTASIL'] } }), 'R185_MUTTASIL');
  assert.equal(citedRule('madd', { item: { class: 'free', aared_at_stop: true }, entry: { rules: [] } }), null);
  assert.equal(citedRule('shadda', { rule: 'R133_R160_IDGHAM_KAMIL' }), null);
  assert.equal(citedRule('qalqalah', { rule: 'R201_QALQALAH_KUBRA' }), 'R201_QALQALAH_KUBRA');
  const q = citation(table, 'R201_QALQALAH_KUBRA');
  assert.ok(q.name_ar && q.row?.url?.startsWith('https://'), 'a citation with a page link');
  assert.ok(q.statusWords, 'its status in words');
});
