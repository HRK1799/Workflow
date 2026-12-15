// Tafseer: the explanation of each ayah from recognised works of tafsir, shown with its source and never changed.
// The texts come from two open services, fetched as they are:
//   - QuranEnc.com (the Encyclopedia of the Noble Quran, by IslamHouse and the Rowwad Translation Center). Its terms
//     allow showing the texts unmodified, with the publisher and QuranEnc.com named, without inappropriate adverts.
//   - api.alquran.cloud (the classical Arabic tafsirs, centuries old).
// Listening: the ayah by the chosen reciter (everyayah.com), then the meaning read by a person where QuranEnc has a
// recording, then the tafsir read aloud by the phone's own voice. Nothing here is written or summarised by the app.

export const QE = 'https://quranenc.com/api/v1/translation/sura';
export const AC = 'https://api.alquran.cloud/v1/surah';

/**
 * The works offered. kind: 'tafsir' (the text is the explanation of the ayah) or 'notes' (a translation of the
 * meaning with the translators' explanatory notes; the notes are the explanation). long: detailed works, best read.
 */
export const TAFSIRS = [
  { id: 'en-rwwad', lang: 'en', language: 'English', kind: 'notes', src: 'qe', key: 'english_rwwad', meaningAudio: true,
    name: 'The meaning, with explanatory notes', by: 'Rowwad Translation Center' },
  { id: 'en-saheeh', lang: 'en', language: 'English', kind: 'notes', src: 'qe', key: 'english_saheeh',
    name: 'Saheeh International, with notes', by: 'Noor International Center' },
  { id: 'ur-junagarhi', lang: 'ur', language: 'Urdu', kind: 'notes', src: 'qe', key: 'urdu_junagarhi', rtl: true,
    name: 'ترجمہ جوناگڑھی، تفسیری حواشی کے ساتھ', by: 'Muhammad Junagarhi (Rowwad Translation Center edition)' },
  { id: 'hi-mukhtasar', lang: 'hi', language: 'Hindi', kind: 'tafsir', src: 'qe', key: 'hindi_mokhtasar',
    name: 'Al-Mukhtasar fi Tafsir al-Quran (अल-मुख़्तसर)', by: 'Tafsir Center for Quranic Studies' },
  { id: 'bn-mukhtasar', lang: 'bn', language: 'Bengali', kind: 'tafsir', src: 'qe', key: 'bengali_mokhtasar',
    name: 'Al-Mukhtasar fi Tafsir al-Quran (আল-মুখতাসার)', by: 'Tafsir Center for Quranic Studies' },
  { id: 'ar-muyassar', lang: 'ar', language: 'Arabic', kind: 'tafsir', src: 'qe', key: 'arabic_moyassar', rtl: true,
    name: 'التفسير الميسر', by: 'King Fahd Glorious Quran Printing Complex' },
  { id: 'ar-mukhtasar', lang: 'ar', language: 'Arabic', kind: 'tafsir', src: 'qe', key: 'arabic_mokhtasar', rtl: true,
    name: 'المختصر في تفسير القرآن الكريم', by: 'Tafsir Center for Quranic Studies' },
  { id: 'ar-jalalayn', lang: 'ar', language: 'Arabic', kind: 'tafsir', src: 'ac', key: 'ar.jalalayn', rtl: true,
    name: 'تفسير الجلالين', by: 'Jalal ad-Din al-Mahalli and Jalal ad-Din as-Suyuti' },
  { id: 'ar-baghawi', lang: 'ar', language: 'Arabic', kind: 'tafsir', src: 'ac', key: 'ar.baghawi', rtl: true, long: true,
    name: 'تفسير البغوي (معالم التنزيل)', by: 'Al-Husayn ibn Mas‘ud al-Baghawi' },
  { id: 'ar-qurtubi', lang: 'ar', language: 'Arabic', kind: 'tafsir', src: 'ac', key: 'ar.qurtubi', rtl: true, long: true,
    name: 'تفسير القرطبي (الجامع لأحكام القرآن)', by: 'Muhammad ibn Ahmad al-Qurtubi' },
];
export const tafsirById = (id) => TAFSIRS.find((t) => t.id === id) || TAFSIRS[0];

/** Where a work's text for one surah comes from. */
export const suraUrl = (t, sura) => (t.src === 'qe' ? `${QE}/${t.key}/${sura}` : `${AC}/${sura}/${t.key}`);
/** Where the credit links to. */
export const sourceUrl = (t, sura = 1) => (t.src === 'qe' ? `https://quranenc.com/en/browse/${t.key}/${sura}` : 'https://alquran.cloud/tafsir');
export const sourceName = (t) => (t.src === 'qe' ? 'QuranEnc.com' : 'alquran.cloud');

const pad3 = (n) => String(n).padStart(3, '0');
/** The meaning of the ayah read by a person (QuranEnc's recordings), for the works that have one. */
export const meaningAudioUrl = (t, sura, aya) => (t.meaningAudio ? `https://d.quranenc.com/data/audio/${t.key}/${pad3(sura)}${pad3(aya)}.mp3` : '');

const clean = (s) => String(s ?? '').replace(/﻿/g, '').trim();
/** A translation's notes, one per marker ("[12] …"), as given. */
export function splitNotes(footnotes) {
  const s = clean(footnotes);
  if (!s) return [];
  return s.split(/\n+(?=\s*\[\d+\])/).map((x) => x.trim()).filter(Boolean);
}

/** One surah of a work, from its service's answer: [{ aya, text, notes }]. */
export function parseSura(t, json) {
  if (t.src === 'qe') {
    return (json?.result ?? []).map((r) => ({ aya: Number(r.aya), text: clean(r.translation), notes: splitNotes(r.footnotes) }));
  }
  return (json?.data?.ayahs ?? []).map((a) => ({ aya: Number(a.numberInSurah), text: clean(a.text), notes: [] }));
}

/** What the phone's voice reads for an ayah: the tafsir, or (for a translation) the notes; without note markers. */
export function spoken(t, entry, { withMeaning = true } = {}) {
  const strip = (s) => s.replace(/\[\d+\]-?/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.kind === 'tafsir') return strip(entry.text);
  const notes = entry.notes.map(strip).join(' ');
  return [withMeaning ? strip(entry.text) : '', notes].filter(Boolean).join('. ');
}

/**
 * Text cut into pieces short enough for a phone's voice (some stop after a long sentence), at the end of a sentence
 * where possible: . ! ? ؟ । ۔ and new lines, then commas, then spaces.
 */
export function chunks(text, max = 220) {
  const out = [];
  let rest = String(text || '').trim();
  while (rest.length > max) {
    const part = rest.slice(0, max + 1);
    let cut = -1;
    for (const re of [/[.!?؟।۔\n](?=\s)[^.!?؟।۔\n]*$/, /[,،؛;:](?=\s)[^,،؛;:]*$/, /\s\S*$/]) {
      const m = part.match(re);
      if (m && m.index > max * 0.3) { cut = m.index + 1; break; }
    }
    if (cut < 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/** The ayah without the Bismillah the text source writes before the first ayah of each surah (but 1 and 9). */
export function withoutBasmala(sura, aya, arabic, basmala) {
  if (aya !== 1 || sura === 1 || sura === 9 || !basmala) return arabic;
  return arabic.startsWith(basmala) ? arabic.slice(basmala.length).trim() : arabic;
}

/** A voice for a language from the phone's list: one made for it, the phone's own first. */
export function pickVoice(voices, lang) {
  const mine = voices.filter((v) => v.lang?.toLowerCase().replace('_', '-').split('-')[0] === lang);
  return mine.find((v) => v.localService && v.default) || mine.find((v) => v.localService) || mine[0] || null;
}

// ---- Fetching, with the surah kept for the visit ----
const cache = new Map();
async function getJson(url, fetchFn) {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`the service answered ${res.status}`);
  return res.json();
}
/** [{ aya, text, notes }] of one surah in one work. */
export function loadTafsir(t, sura, fetchFn = fetch) {
  const k = `${t.id}/${sura}`;
  if (!cache.has(k)) cache.set(k, getJson(suraUrl(t, sura), fetchFn).then((j) => parseSura(t, j)).catch((e) => { cache.delete(k); throw e; }));
  return cache.get(k);
}
/** [{ aya, arabic }] of one surah (Uthmani script, from api.alquran.cloud), without the Bismillah line. */
export function loadArabic(sura, fetchFn = fetch) {
  const k = `ar/${sura}`;
  if (!cache.has(k)) {
    cache.set(k, (async () => {
      const [j, b] = await Promise.all([getJson(`${AC}/${sura}/quran-uthmani`, fetchFn), sura === 1 || sura === 9 ? null : loadArabic(1, fetchFn)]);
      const basmala = b?.[0]?.arabic ?? '';
      return j.data.ayahs.map((a) => ({ aya: a.numberInSurah, arabic: withoutBasmala(sura, a.numberInSurah, clean(a.text), basmala) }));
    })().catch((e) => { cache.delete(k); throw e; }));
  }
  return cache.get(k);
}
