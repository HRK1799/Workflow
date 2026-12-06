// Turns a need's adhkar, or a bundle of ayat, into the reader's list (adhkarview.js): each item with its Arabic,
// transliteration, meaning, how many times it is said, its recording(s) and its reference.
// Recordings: a hadith dua is recited by Hisn al-Muslim's own recording of that dua (hisnmuslim.com), a Quranic one
// by the chosen reciter, ayah by ayah (everyayah.com). A dua with no recording is shown to read.
import { SURAHS, ayahAudioUrl } from './quran.js';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);
export const hisnAudio = (id) => `https://www.hisnmuslim.com/audio/ar/${id}.mp3`;

/** A need's entries (from dhikr.json) as reader items. A sequence (Bismillah ×3, then …) gives one item per part. */
export function needItems(entries, reciter) {
  return entries.flatMap((it) => {
    if (it.steps?.length) {
      return it.steps.map((s, k) => ({
        ar: s.ar, translit: s.tr || '', en: s.en, repeat: s.n || 1, audio: s.hisn ? [hisnAudio(s.hisn)] : [],
        ref: `${it.src} · part ${k + 1} of ${it.steps.length}`, when: k === 0 ? it.when || '' : '',
      }));
    }
    const audio = it.hisn ? [hisnAudio(it.hisn)] : it.ayat ? it.ayat.map(([s, a]) => ayahAudioUrl(reciter, s, a)) : [];
    return [{
      ar: it.ar, translit: it.quran ? '' : it.tr || '', en: it.en, repeat: it.n || 1, audio, ref: it.src, when: it.when || '',
      note: it.partAyah ? 'The recitation is of the whole ayah; the dua is the part shown.' : '',
    }];
  });
}

/** A bundle's ayat ([{ s, a, arabic, translation }]) as reader items, one per ayah. */
export function bundleItems(ayat, reciter) {
  return ayat.map((x) => ({
    ar: `${x.arabic} ﴿${arNum(x.a)}﴾`, translit: '', en: x.translation, repeat: 1, audio: [ayahAudioUrl(reciter, x.s, x.a)],
    ref: `${SURAHS[x.s - 1][0]} ${x.s}:${x.a}`, when: '',
  }));
}

/** Seconds to leave for reading a dua that has no recording, while playing all: about a word a second, 4 to 40. */
export const readSeconds = (item) => Math.max(4, Math.min(40, Math.round(item.ar.split(/\s+/).length * 1.1 * (item.repeat || 1))));
