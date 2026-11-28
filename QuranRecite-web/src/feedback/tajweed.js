// The tajweed table (public/tajweed-table.json, built by tools/build_tajweed_table.py from Quran Lab's
// quran-tajweed-phonetics dataset): per ayah the lengthening entries, the geminate letters and the qalqalah letters,
// by unit index without the word bars, and for the rules used their names and where the books state them.

/** 32-bit FNV-1a over unit ids, as the build script writes it. */
export function fnv1a(ids) {
  let h = 0x811c9dc5;
  for (const i of ids) {
    h ^= i;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * The engine's input extras for an ayah, or null when the table does not match the model's units (then madd and
 * the citations are left out for that ayah rather than guessed).
 */
export function ayahTajweed(table, surah, ayah, units) {
  const e = table.ayat[`${surah}:${ayah}`];
  if (!e || e.h !== fnv1a(units)) return null;
  return {
    lengthening: e.l.map(([unit, cls, scoring, rules]) => ({ unit, class: table.classes[cls], scoring, rules })),
    geminate: e.g.map(([unit]) => unit),
    geminateRules: new Map(e.g.map(([unit, rule]) => [unit, rule])),
    qalqalahRules: new Map(e.q.map(([unit, rule]) => [unit, rule])),
  };
}

const PREFIX = (rules, prefixes) => rules.find((r) => prefixes.some((p) => r.startsWith(p))) ?? null;

/**
 * Which rule id a flag shows (sdk.quranlab.ai/docs/engine, "Where the books state the rule"), or null for none.
 * kind: 'madd' (item: the engine's madd item, entry: its lengthening entry), 'qalqalah' or 'shadda' (rule: the
 * letter's rule id from the table).
 */
export function citedRule(kind, { item, entry, rule } = {}) {
  if (kind === 'madd') {
    const rules = entry?.rules ?? [];
    if (item.aared_at_stop) return rules.includes('R189_AARED') ? 'R189_AARED' : null;
    if (item.class === 'lazim') return PREFIX(rules, ['R187', 'R188', 'R011_MUQATTAAT']);
    if (item.class === 'muttasil') return PREFIX(rules, ['R185_MUTTASIL']);
    if (item.class === 'free') return PREFIX(rules, ['R186_MUNFASIL', 'R189_AARED', 'R184_SILAH_KUBRA']);
    return ['R181_BADAL', 'R121_MADD_EWAD', 'R180_PAUSAL_GLIDE'].find((r) => rules.includes(r)) ?? 'R180_TABEEI';
  }
  if (kind === 'qalqalah') return rule ?? null;
  if (kind === 'shadda') return rule && rule !== 'R133_R160_IDGHAM_KAMIL' ? rule : null; // none at the merged noon places
  return null;
}

const STATUS_WORDS = {
  quoted: 'The quoted words are on this page',
  bayt: 'The cited bayt is on this page',
  on_cited_page: "This page holds the rule's terms",
  located: "Found in this work by the rule's terms",
};

/** What to show under a flag: { name_ar, name_en, row?, statusWords? }, exactly as the files give them. */
export function citation(table, ruleId) {
  const c = ruleId ? table.citations[ruleId] : null;
  if (!c) return null;
  return { ...c, statusWords: c.row ? STATUS_WORDS[c.row.status] : null };
}
