import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokensToArabic } from '../src/arabic.js';

const t = (s) => s.split(' ');
const ar = (s) => s.normalize('NFC');

test('Bismillah as the model heard it (sample clip Husary_001001)', () => {
  assert.equal(
    tokensToArabic(t('ب i س م i ل aa ه i ر a ح م aa ن i ر a ح ii م')),
    ar('بِسْمِلَاهِرَحْمَانِرَحِيمْ'),
  );
});

test('word bars become spaces', () => {
  assert.equal(tokensToArabic(t('ق u ل | ه u و a')), ar('قُلْ هُوَ'));
});

test('a doubled letter is written once with a shadda', () => {
  assert.equal(tokensToArabic(t('ر a ب ب i')), ar('رَبِّ'));
});

test('a word-initial hamza sits on its seat', () => {
  assert.equal(tokensToArabic(t('ء i ي ي aa ك a')), ar('إِيَّاكَ'));
  assert.equal(tokensToArabic(t('ء a ح a د')), ar('أَحَدْ'));
  assert.equal(tokensToArabic(t('ء aa م a ن')), ar('آمَنْ'));
});

test('the ikhfa nasal is a noon with no sukun', () => {
  assert.equal(tokensToArabic(t('م i ں ك u م')), ar('مِنكُمْ'));
});

test('while the take runs, the last letter gets no sukun', () => {
  assert.equal(tokensToArabic(t('ب i س م'), { final: false }), ar('بِسْم'));
  assert.equal(tokensToArabic(t('ب i س م'), { final: true }), ar('بِسْمْ'));
});

test('a foreign sound shows as a dot, blanks are skipped', () => {
  assert.equal(tokensToArabic(['<blk>', 'ب', 'a', '<foreign>']), ar('بَ·'));
});

test('empty input', () => {
  assert.equal(tokensToArabic([]), '');
});

test('a vowel right after another vowel sits on its own alif', () => {
  assert.equal(tokensToArabic(t('ه u a')), ar('هُاَ'));
  assert.equal(tokensToArabic(t('ه u ii')), ar('هُاِي'));
});
