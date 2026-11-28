// Development only: the engine's live check (https://sdk.quranlab.ai/docs/engine, "Prove it"). Plays every sample
// clip of the loaded model on the CPU engine in each context of the vectors file, with the engine's heads, runs the
// engine with model.calibration and model.reference, and compares with that context's cases. This proves the app
// hands the engine the whole take.
import { runEngine } from './engine.js';

const INDEX = 'https://sdk.quranlab.ai/engine-vectors/index.json';
const HEADS = ['log_probs', 'inter1_log_probs', 'timing_log_probs', 'gem', 'attr_qalqalah'];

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

/** The differences between an engine result and a vectors case (empty when they agree within the tolerance). */
function differences(r, c, tol) {
  const out = [];
  const num = (g, w, t, what) => {
    if (w === null ? g !== null : Math.abs(g - w) > t) out.push(`${what}: ${g} vs ${w}`);
  };
  const same = (g, w, what) => { if (JSON.stringify(g) !== JSON.stringify(w)) out.push(`${what} differ`); };
  same(r.path, c.path, 'path');
  c.sites.forEach((ws, k) => {
    const gs = r.sites[k];
    if (!gs) return out.push(`site ${ws.i} missing`);
    for (const [cls, w] of Object.entries(ws.classes)) {
      const g = gs.classes[cls];
      if (!g) { out.push(`site ${ws.i} ${cls} missing`); continue; }
      same(g.alternative, w.alternative, `site ${ws.i} ${cls} alternative`);
      num(g.fused, w.fused, tol.llr, `site ${ws.i} ${cls} fused`);
    }
    same(gs.flagged, ws.flagged, `site ${ws.i} flags`);
  });
  c.words.forEach((w, k) => {
    const g = r.words[k];
    if (!g) return out.push(`word ${w.word} missing`);
    num(g.fused, w.fused, tol.llr, `word ${w.word} fused`);
    same(g.flagged, w.flagged, `word ${w.word} flags`);
  });
  same(r.spans, c.spans, 'spans');
  c.qalqalah.forEach((w, k) => { num(r.qalqalah[k]?.p_burst, w.p_burst, tol.probability, `qalqalah ${w.i}`); same(r.qalqalah[k]?.flagged, w.flagged, `qalqalah ${w.i} flags`); });
  c.gemination.forEach((w, k) => { num(r.gemination[k]?.p_held, w.p_held, tol.probability, `gemination ${w.i}`); });
  c.madd.items.forEach((w, k) => { num(r.madd.items[k]?.ratio, w.ratio, tol.ratio, `madd ${w.i} ratio`); same(r.madd.items[k]?.flagged, w.flagged, `madd ${w.i} flags`); });
  same(r.must_flag, c.must_flag, 'must_flag');
  return out;
}

export async function liveCheck(model) {
  const calibration = model.calibration;
  if (!calibration) return { skipped: 'model.calibration is null: the app shows what was heard and judges nothing' };
  const index = await (await fetch(INDEX)).json();
  const entry = index.files.find((f) => f.calibration_sha256 === calibration.sha256);
  if (!entry) return { skipped: `No engine vectors for calibration ${calibration.sha256} yet.` };
  const vectors = await (await fetch(entry.url)).json();
  await model.reference.fetch();
  const names = Array.from({ length: model.tokens.count }, (_, id) => model.tokens.name(id));
  const clips = new Map(model.sampleClips.map((c) => [c.name, c]));
  const results = [];
  for (const context of entry.contexts) {
    const heads = new Map();
    for (const c of vectors.cases.filter((x) => x.context === context && !x.clip_set)) {
      const clip = clips.get(c.clip);
      if (!clip) { results.push({ id: c.id, skipped: 'no such sample clip on this build' }); continue; }
      if (!heads.has(c.clip)) {
        const session = await model.listen({ from: clip, heads: [...HEADS, 'conf'], backend: 'cpu', pace: 'fast', context });
        for await (const chunk of session.chunks) void chunk;
        const h = await session.finish();
        heads.set(c.clip, Object.fromEntries(HEADS.map((n) => {
          const x = h.get(n);
          return [n, { frames: x.frames, classes: x.classes, values: x.values }];
        })));
      }
      // The units come from model.reference, with the case's mutation applied; a probe brings its own input.
      let input = c.input;
      if (c.kind !== 'probe') {
        const ref = await model.reference.units(c.ayah[0], c.ayah[1]);
        const units = [...ref.units];
        if (c.mutation) {
          let k = -1;
          const at = units.findIndex((u) => u !== 1 && ++k === c.mutation.unit);
          units[at] = c.mutation.to;
        }
        if (JSON.stringify(units) !== JSON.stringify(c.input.units)) {
          results.push({ id: c.id, ok: false, diff: ['model.reference units differ from the case'] });
          continue;
        }
        input = { ...c.input, units, words: ref.words };
      }
      const r = runEngine({
        heads: heads.get(c.clip), calibration: withChanges(calibration.json, c.calibration_changes),
        context, input, names, optIn: c.opt_in ?? [],
      });
      const diff = differences(r, c, vectors.tolerance);
      results.push({ id: c.id, ok: diff.length === 0, ...(diff.length ? { diff: diff.slice(0, 5) } : {}) });
    }
  }
  const failed = results.filter((x) => x.ok === false);
  return { calibration: calibration.sha256, cases: results.length, passed: results.filter((x) => x.ok).length, failed: failed.length, failures: failed.slice(0, 10), skipped: results.filter((x) => x.skipped).length };
}
