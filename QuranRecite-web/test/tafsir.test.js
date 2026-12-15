import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TAFSIRS, tafsirById, suraUrl, meaningAudioUrl, splitNotes, parseSura, spoken, chunks, withoutBasmala, pickVoice, loadTafsir } from '../src/tafsir.js';

const fixture = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'));

test('every work has a source, a language and a name; ids are unique', () => {
  assert.equal(new Set(TAFSIRS.map((t) => t.id)).size, TAFSIRS.length);
  for (const t of TAFSIRS) { assert.ok(['qe', 'ac'].includes(t.src) && t.key && t.lang && t.name && t.by, t.id); }
  assert.equal(tafsirById('nope').id, TAFSIRS[0].id);
});

test('addresses of a surah and of the meaning recordings', () => {
  assert.equal(suraUrl(tafsirById('ar-muyassar'), 2), 'https://quranenc.com/api/v1/translation/sura/arabic_moyassar/2');
  assert.equal(suraUrl(tafsirById('ar-jalalayn'), 2), 'https://api.alquran.cloud/v1/surah/2/ar.jalalayn');
  assert.equal(meaningAudioUrl(tafsirById('en-rwwad'), 2, 255), 'https://d.quranenc.com/data/audio/english_rwwad/002255.mp3');
  assert.equal(meaningAudioUrl(tafsirById('ar-muyassar'), 2, 255), '');
});

test('QuranEnc: the meaning and its notes, one per marker, as given', () => {
  const s = parseSura(tafsirById('en-rwwad'), fixture('qe_english_rwwad_112.json'));
  assert.equal(s.length, 4);
  assert.deepEqual(s.map((x) => x.aya), [1, 2, 3, 4]);
  assert.ok(s[0].text.length > 10);
  assert.deepEqual(splitNotes('[1] One.\n[2] Two,\nstill two.\n[3] Three.'), ['[1] One.', '[2] Two,\nstill two.', '[3] Three.']);
  assert.deepEqual(splitNotes(''), []);
});

test('alquran.cloud: the tafsir of each ayah, without a byte-order mark', () => {
  const s = parseSura(tafsirById('ar-jalalayn'), fixture('ac_jalalayn_112.json'));
  assert.equal(s.length, 4);
  assert.ok(!s[1].text.startsWith('﻿'));
  assert.deepEqual(s[0].notes, []);
});

test('what the voice reads: the tafsir, or the meaning and its notes, without markers', () => {
  const tafsir = tafsirById('ar-muyassar'), notes = tafsirById('en-rwwad');
  assert.equal(spoken(tafsir, { text: 'نص التفسير[1]', notes: [] }), 'نص التفسير');
  assert.equal(spoken(notes, { text: 'Say[1], He is Allah', notes: ['[1] O Prophet.'] }), 'Say , He is Allah. O Prophet.');
  assert.equal(spoken(notes, { text: 'Say', notes: ['[1] O Prophet.'] }, { withMeaning: false }), 'O Prophet.');
});

test('long text is cut at sentence ends, short enough for a voice, and nothing is lost', () => {
  const text = 'First sentence is here. '.repeat(30) + 'جملة عربية طويلة، ' .repeat(20);
  const c = chunks(text, 120);
  assert.ok(c.every((x) => x.length <= 121), c.map((x) => x.length).join(','));
  assert.equal(c.join(' ').replace(/\s+/g, ' '), text.trim().replace(/\s+/g, ' '));
  assert.deepEqual(chunks('Short.'), ['Short.']);
  assert.deepEqual(chunks(''), []);
});

test('the Bismillah written before ayah 1 is taken off, but not in Al-Fatihah or At-Tawbah', () => {
  const b = 'بِسْمِ ٱللَّهِ';
  assert.equal(withoutBasmala(2, 1, `${b} الٓمٓ`, b), 'الٓمٓ');
  assert.equal(withoutBasmala(1, 1, b, b), b);
  assert.equal(withoutBasmala(2, 2, `${b} x`, b), `${b} x`);
});

test('a voice for the language, the phone\'s own first', () => {
  const v = [{ lang: 'en-US', localService: false }, { lang: 'ur_PK', localService: true }, { lang: 'ar-SA', localService: false }, { lang: 'ar-EG', localService: true }];
  assert.equal(pickVoice(v, 'ur').lang, 'ur_PK');
  assert.equal(pickVoice(v, 'ar').lang, 'ar-EG');
  assert.equal(pickVoice(v, 'bn'), null);
});

test('a surah is fetched once per visit, and fetched again after a failure', async () => {
  let n = 0;
  const ok = async () => { n += 1; return { ok: true, json: async () => fixture('ac_jalalayn_112.json') }; };
  const t = tafsirById('ar-jalalayn');
  await loadTafsir(t, 112, ok); await loadTafsir(t, 112, ok);
  assert.equal(n, 1);
  const bad = async () => ({ ok: false, status: 503 });
  await assert.rejects(loadTafsir(tafsirById('ar-qurtubi'), 113, bad), /503/);
  assert.equal((await loadTafsir(tafsirById('ar-qurtubi'), 113, ok)).length, 4);
});
