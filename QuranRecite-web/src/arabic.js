// Writes what the model heard (its token names) as vowelled Arabic letters, for reading. It spells the sounds heard,
// so the result follows pronunciation, not the mushaf's spelling (no silent letters, no hamzat al-wasl, a merged
// letter written once). It is a display of the model's output only: it never compares with an ayah or judges.

const FATHA = 'َ';
const KASRA = 'ِ';
const DAMMA = 'ُ';
const SUKUN = 'ْ';
const SHADDA = 'ّ';

/** The short vowels and the long vowels (short vowel mark + its letter of lengthening). */
const VOWELS = {
  a: FATHA,
  i: KASRA,
  u: DAMMA,
  aa: FATHA + 'ا', // ا
  ii: KASRA + 'ي', // ي
  uu: DAMMA + 'و', // و
};

const WORD_BAR = '|';
const FOREIGN = '<foreign>';
const BLANK = '<blk>';
const IKHFA_NASAL = 'ں';
const HAMZA = 'ء';

const isVowel = (t) => Object.hasOwn(VOWELS, t);
/** The 28 letters, hamza and the ikhfa nasal: every token that is not a vowel, the word bar or a special token. */
const isConsonant = (t) => !isVowel(t) && t !== WORD_BAR && t !== FOREIGN && t !== BLANK;

/** A word-initial hamza is written on its seat: أَ أُ إِ (and آ for a long a). */
function hamzaSeat(vowel) {
  if (vowel === 'i' || vowel === 'ii') return 'إ'; // إ
  if (vowel === 'aa') return 'آ'; // آ (madda carries the long a)
  return 'أ'; // أ
}

/**
 * Token names in, Arabic text out. `final` says whether the take has ended: until then the last consonant may still
 * be followed by a vowel, so it gets no sukun.
 */
export function tokensToArabic(names, { final = true } = {}) {
  let out = '';
  let wordStart = true;
  for (let i = 0; i < names.length; i++) {
    const t = names[i];
    if (t === WORD_BAR) {
      if (!out.endsWith(' ') && out !== '') out += ' ';
      wordStart = true;
      continue;
    }
    if (t === BLANK) continue;
    if (t === FOREIGN) {
      out += '·';
      wordStart = false;
      continue;
    }
    if (isVowel(t)) {
      // A vowel with no consonant before it (a word that starts on a vowel, or a vowel right after another vowel):
      // carry it on an alif, so two vowel marks never stack on one letter.
      const afterVowel = i > 0 && isVowel(names[i - 1]);
      if (wordStart || afterVowel) out += t === 'aa' ? 'آ' : 'ا' + VOWELS[t];
      else out += VOWELS[t];
      wordStart = false;
      continue;
    }
    // A consonant.
    const next = names[i + 1];
    let letter = t === IKHFA_NASAL ? 'ن' : t;
    if (t === HAMZA && wordStart && isVowel(next)) {
      out += hamzaSeat(next);
      if (next !== 'aa') out += VOWELS[next].charAt(0);
      i++; // the vowel is written with its seat
      wordStart = false;
      continue;
    }
    // The same letter twice with nothing between: one letter with a shadda.
    if (next === t && t !== IKHFA_NASAL) {
      letter += SHADDA;
      i++;
    }
    out += letter;
    wordStart = false;
    const after = names[i + 1];
    // No vowel follows: a sukun, except on the ikhfa nasal (hidden, not stopped) and on a last letter that may still change.
    const ended = after === undefined ? final : after === WORD_BAR || isConsonant(after) || after === FOREIGN;
    if (ended && t !== IKHFA_NASAL && !(after === undefined && !final)) out += SUKUN;
  }
  return out.trim().normalize('NFC'); // the standard order of the marks (kasra before shadda)
}
