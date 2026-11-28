#!/usr/bin/env python3
"""Build the app's tajweed table from Quran Lab's reference (run once, offline; the app ships the output).

Inputs (pinned revisions; see README "Tajweed table"):
  --dataset  a folder with quran_phonetics.jsonl, rulings.jsonl and rule_citations.jsonl from
             https://huggingface.co/datasets/Quran-Lab/quran-tajweed-phonetics
Output: src/feedback/tajweed-table.json

The join is Quran Lab's (sdk.quranlab.ai/docs/reference): units, first = phones_to_tj3_units([[p] for p in phones]);
unit i of model.reference is made of the phones k with first[k] == i. phones_to_tj3_units is quran-g2p's
(src/quran_g2p/tokenlayer_tj3.py, github.com/Quran-Lab/quran-g2p); it is written out below as join() so that this
script runs no downloaded code, and test/tajweed-table.test.js checks its units against the model's reference. Indices in the table count the units without
the word bars, as the engine's input does. Nothing here is typed by hand: every value comes from the two sources.
"""
import argparse
import json
from pathlib import Path

SHOWABLE = ("quoted", "bayt", "on_cited_page", "located")
MADD_RULE_PREFIXES = ("R18", "R121_", "R011_")  # the rule ids the engine and the citations read on a madd phone
QALQALAH_RULES = ("R200_QALQALAH_SUGHRA", "R201_QALQALAH_KUBRA", "R202_QALQALAH_AKBAR")
GEMINATE_RULES = ("R141_IDGHAM_GHUNNA", "R141_IDGHAM_GHUNNA_NAQIS", "R142_IDGHAM_BILA_GHUNNA", "R160_MUTAMATHILAYN",
                  "R170_GHUNNA_MUSHADDADAH", "R133_R160_IDGHAM_KAMIL")
CLASSES = ["fixed2", "free", "muttasil", "lazim"]


# The model's 38 tokens (tj3): <blk> 0, | 1, the 28 consonants 2-29, the ikhfa nasal 30, a i u aa ii uu 31-36.
CONSONANTS = ["hamza", "beh", "teh", "theh", "jeem", "hah", "khah", "dal", "thal", "reh", "zain", "seen", "sheen", "sad",
              "dad", "tah", "zah", "ain", "ghain", "feh", "qaf", "kaf", "lam", "meem", "noon", "heh", "waw", "yeh"]
CONS_ID = {c: 2 + i for i, c in enumerate(CONSONANTS)}
CONS_ID.update({"noon_mukhfah": 30, "meem_mukhfah": CONS_ID["meem"], "hamza_musahhala": CONS_ID["hamza"]})
VOWEL_ID = {"fatha": 31, "kasra": 32, "damma": 33, "fatha_imala": 31, "damma_mukhtalasa": 33}
MADD_ID = {"alef_madd": 34, "waw_madd": 36, "yeh_madd": 35, "alef_imala": 34}
SHORT = {31, 32, 33}
BAR, FOREIGN = 1, 37


def join(phones):
    """quran-g2p's phones_to_tj3_units([[p] for p in phones]): (unit ids with the word bar, first[k] per phone)."""
    out, first, prev = [], [], None
    for p in phones:
        w = p.get("word_index")
        if prev is not None and w != prev and out and out[-1] != BAR:
            out.append(BAR)
        base = p["base"]
        if base in MADD_ID:  # a short vowel and its madd letter are one long vowel
            if out and out[-1] in SHORT:
                out[-1] = MADD_ID[base]
            else:
                out.append(MADD_ID[base])
        elif base in VOWEL_ID:
            out.append(VOWEL_ID[base])
        elif base in CONS_ID:
            out.append(CONS_ID[base])
        elif base == "<foreign>":
            if not out or out[-1] != FOREIGN:
                out.append(FOREIGN)
        else:
            raise ValueError(f"no token for phone base {base!r}")
        first.append(len(out) - 1)
        prev = w
    return out, first


def fnv1a(ids):
    """32-bit FNV-1a over the unit ids (word bars included): the app checks model.reference against it."""
    h = 0x811C9DC5
    for i in ids:
        h ^= i
        h = (h * 0x01000193) & 0xFFFFFFFF
    return format(h, "08x")


def madd_class(rules):
    """Step 11 of the engine page: the class of a long vowel from its rule ids."""
    if any(r.startswith(("R187", "R188", "R011_MUQATTAAT")) for r in rules):
        return "lazim"
    if any(r.startswith("R185_MUTTASIL") for r in rules):
        return "muttasil"
    if any(r.startswith(("R186_MUNFASIL", "R189_AARED", "R184_SILAH_KUBRA")) for r in rules):
        return "free"
    return "fixed2"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--g2p-commit", required=True)
    ap.add_argument("--dataset-revision", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    ds = Path(a.dataset)

    ayat, used_rules = {}, set()
    for line in (ds / "quran_phonetics.jsonl").open(encoding="utf-8"):
        row = json.loads(line)
        units, first = join(row["phones"])
        nobar, k = [], 0
        for u in units:
            nobar.append(-1 if u == BAR else k)
            k += u != BAR
        lengthening, geminate, qalqalah = {}, [], []
        for p, f in zip(row["phones"], first):
            i = nobar[f]
            rules = [r for r in p.get("rules", []) if r != "EMIT"]
            if p.get("kind") == "madd" and p.get("length"):
                madd_rules = [r for r in rules if r.startswith(MADD_RULE_PREFIXES)]
                lengthening[i] = [i, CLASSES.index(madd_class(rules)), p["length"]["scoring"], madd_rules]
                used_rules.update(madd_rules)
            if p.get("kind") == "consonant" and p.get("geminated"):
                g = next((r for r in rules if r in GEMINATE_RULES), None)
                geminate.append([i, g])
                if g:
                    used_rules.add(g)
            if p.get("qalqalah"):
                q = next((r for r in rules if r in QALQALAH_RULES), None)
                qalqalah.append([i, q])
                if q:
                    used_rules.add(q)
        ayat[f"{row['surah']}:{row['ayah']}"] = {
            "h": fnv1a(units),
            "l": sorted(lengthening.values()),
            "g": geminate,
            "q": qalqalah,
        }

    rulings = {}
    for line in (ds / "rulings.jsonl").open(encoding="utf-8"):
        r = json.loads(line)
        rulings[r["rule_id"]] = r
    rows = {}
    for line in (ds / "rule_citations.jsonl").open(encoding="utf-8"):
        c = json.loads(line)
        rows.setdefault(c["rule_id"], []).append(c)
    citations = {}
    for rid in sorted(used_rules):
        r = rulings.get(rid)
        if not r:
            continue
        show = next((c for c in sorted(rows.get(rid, []), key=lambda c: c["n"]) if c.get("status") in SHOWABLE), None)
        entry = {"name_ar": r.get("name_ar"), "name_en": r.get("name_en")}
        if show:
            entry["row"] = {k: show[k] for k in ("status", "work", "work_ar", "author", "edition", "volume", "page", "bayt", "url", "excerpt", "remark") if show.get(k) is not None}
        citations[rid] = entry

    out = {
        "format": "quran-recite.tajweed-table/1",
        "sources": {
            "dataset": f"huggingface.co/datasets/Quran-Lab/quran-tajweed-phonetics@{a.dataset_revision}",
            "g2p": f"github.com/Quran-Lab/quran-g2p@{a.g2p_commit}",
            "licence": "Quran Lab: dataset NPL-1.2, engine NPL-1.3",
        },
        "classes": CLASSES,
        "ayat": ayat,
        "citations": citations,
    }
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"ayat {len(ayat)}, rules with citations {len(citations)}, bytes {Path(a.out).stat().st_size}")


if __name__ == "__main__":
    main()
