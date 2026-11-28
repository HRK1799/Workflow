// The gate for the feedback engine: Quran Lab's published engine vectors for the loaded model's calibration
// (https://sdk.quranlab.ai/engine-vectors/index.json). Every number within the file's tolerance, every flag exact.
// A failure here is a fault in the engine, never in the vectors; the tolerance is never loosened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runEngine, _crossCheck } from '../src/feedback/engine.js';
import { TOKEN_NAMES } from '../src/feedback/tokens.js';

const FILE = new URL('./fixtures/engine-vectors-747b7b4cff040efbd46b2ef709f9344c35771b109a4ca1bee1e52b65a5bd991c.json', import.meta.url);
const SHA256 = 'b4a4f6b9b78cfd11d91009ef5f953de97adba03f8f4eae6c1860ba2d337199a2'; // from the index
const raw = readFileSync(FILE);
const vectors = JSON.parse(raw);
const baseCalibration = typeof vectors.calibration === 'string' ? JSON.parse(vectors.calibration) : vectors.calibration;
const tol = vectors.tolerance;
const byId = new Map(vectors.cases.map((c) => [c.id, c]));

function decodeHeads(h) {
  const out = {};
  for (const [name, x] of Object.entries(h)) {
    const bytes = Buffer.from(x.float32le_base64, 'base64');
    const f = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
    out[name] = { frames: x.frames, classes: x.classes, values: Float64Array.from(f) };
  }
  return out;
}

function withChanges(cal, changes) {
  const c = structuredClone(cal);
  for (const [path, value] of Object.entries(changes ?? {})) {
    const keys = path.split('.');
    let o = c;
    for (const k of keys.slice(0, -1)) o = o[k];
    o[keys.at(-1)] = value;
  }
  return c;
}

const near = (got, want, t, what) => {
  if (want === null) return assert.equal(got, null, what);
  assert.ok(Math.abs(got - want) <= t, `${what}: ${got} vs ${want} (tolerance ${t})`);
};

test('the vectors file is the one the index names', () => {
  assert.equal(createHash('sha256').update(raw).digest('hex'), SHA256);
});

const withHeads = vectors.cases.filter((c) => c.heads || c.heads_from);

test('the fast window likelihood equals a full forward pass', () => {
  const c = byId.get('c16_l64/Husary_112001');
  const h = decodeHeads(c.heads).log_probs;
  const P = c.path;
  for (const [lo, hi, win] of [[0, 1, [22, 31]], [3, 4, [27]], [0, 0, []], [14, 15, [9, 31, 9]], [15, 15, [8]], [5, 6, []]]) {
    const { fast, full } = _crossCheck(h, P, lo, Math.min(hi, P.length - 1), win);
    near(fast, full, 1e-9, `window ${lo}-${hi}`);
  }
});

for (const c of withHeads) {
  test(`engine vectors: ${c.id}`, () => {
    const heads = decodeHeads(c.heads ?? byId.get(c.heads_from).heads);
    const r = runEngine({
      heads,
      calibration: withChanges(baseCalibration, c.calibration_changes),
      context: c.context,
      input: c.input,
      names: TOKEN_NAMES,
      optIn: c.opt_in ?? [],
    });
    assert.deepEqual(r.path, c.path, 'path');
    assert.deepEqual(r.path_word, c.path_word, 'path_word');
    assert.equal(r.sites.length, c.sites.length, 'number of sites');
    c.sites.forEach((ws, k) => {
      const gs = r.sites[k];
      assert.equal(gs.i, ws.i); assert.deepEqual(gs.window, ws.window, `site ${ws.i} window`); assert.equal(gs.word, ws.word);
      assert.deepEqual(Object.keys(gs.classes).sort(), Object.keys(ws.classes).sort(), `site ${ws.i} classes`);
      for (const [cls, w] of Object.entries(ws.classes)) {
        const g = gs.classes[cls];
        assert.deepEqual(g.alternative, w.alternative, `site ${ws.i} ${cls} alternative`);
        assert.equal(g.label, w.label, `site ${ws.i} ${cls} label`);
        near(g.llr_log_probs, w.llr_log_probs, tol.llr, `site ${ws.i} ${cls} llr_log_probs`);
        near(g.llr_inter1, w.llr_inter1, tol.llr, `site ${ws.i} ${cls} llr_inter1`);
        near(g.fused, w.fused, tol.llr, `site ${ws.i} ${cls} fused`);
      }
      assert.deepEqual(gs.flagged, ws.flagged, `site ${ws.i} flags`);
    });
    assert.equal(r.words.length, c.words.length, 'number of words');
    c.words.forEach((w, k) => {
      const g = r.words[k];
      assert.equal(g.word, w.word); near(g.fused, w.fused, tol.llr, `word ${w.word} fused`);
      assert.equal(g.label, w.label, `word ${w.word} label`); assert.equal(g.class, w.class, `word ${w.word} class`);
      assert.deepEqual(g.flagged, w.flagged, `word ${w.word} flags`);
    });
    assert.deepEqual(r.spans, c.spans, 'spans');
    near(r.madd.short_vowel_median_frames, c.madd.short_vowel_median_frames, tol.ratio, 'short vowel median');
    assert.equal(r.madd.items.length, c.madd.items.length, 'lengthening items');
    c.madd.items.forEach((w, k) => {
      const g = r.madd.items[k];
      assert.equal(g.i, w.i); assert.equal(g.class, w.class, `madd ${w.i} class`); assert.deepEqual(g.scoring, w.scoring);
      assert.equal(g.aared_at_stop, w.aared_at_stop, `madd ${w.i} aared`);
      near(g.ratio, w.ratio, tol.ratio, `madd ${w.i} ratio`);
      assert.deepEqual(g.count, w.count, `madd ${w.i} count`); assert.deepEqual(g.flagged, w.flagged, `madd ${w.i} flags`);
    });
    assert.equal(r.qalqalah.length, c.qalqalah.length, 'qalqalah sites');
    c.qalqalah.forEach((w, k) => {
      const g = r.qalqalah[k];
      assert.equal(g.i, w.i); near(g.p_burst, w.p_burst, tol.probability, `qalqalah ${w.i}`);
      assert.deepEqual(g.flagged, w.flagged, `qalqalah ${w.i} flags`);
    });
    assert.equal(r.gemination.length, c.gemination.length, 'gemination sites');
    c.gemination.forEach((w, k) => {
      const g = r.gemination[k];
      assert.equal(g.i, w.i); near(g.p_held, w.p_held, tol.probability, `gemination ${w.i}`);
      assert.deepEqual(g.flagged, w.flagged, `gemination ${w.i} flags`);
    });
    assert.deepEqual(r.must_flag, c.must_flag, 'must_flag');
  });
}
