// The Adhkar page (from More): the morning and evening adhkar (adhkarview.js), adhkar for a need (illness, worry,
// travel…) from the Dhikr library, each with its source, and "My adhkar": bundles of ayat the reciter puts together
// from the Quran. A need, or a bundle, plays in the reader (read and listen); each dua or bundle can also be counted
// in the Dhikr counter.
import { icon, setIcon } from './icons.js';
import { SURAHS, RECITERS } from './quran.js';
import { ayahText } from './ayahtext.js';
import { stepsOf } from './dhikr.js';
import { loadMine, saveMine, checkRange, checkBundle, countOf, refOf, ayatOf, makeMine, MAX_AYAT } from './myadhkar.js';
import { needItems, bundleItems } from './readerlist.js';

const $ = (id) => document.getElementById(id);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/**
 * openDhikr(id): opens an entry in the Dhikr counter. listen(list, { autoplay }): opens a list in the reader
 * (adhkarview's openList). reciter(): the chosen reciter's id.
 */
export function initAdhkarPage({ openDhikr, listen, reciter }) {
  let data = null;
  let need = '';
  const reciterName = () => RECITERS.find(([id]) => id === reciter())?.[1] || 'the reciter';

  // A row like the Dhikr library's: the Arabic, a short name, when to say it and its source. extras: buttons after it.
  function row(it, { onOpen = () => openDhikr(it.id), detail = null, extras = [] } = {}) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = 'dhikr-row';
    const steps = stepsOf(it);
    const badge = steps.length > 1 ? `${steps.length} parts` : steps[0].n ? `×${steps[0].n}` : it.goal ? `×${it.goal}` : 'Your count';
    b.innerHTML = `<span class="dhikr-row-icon">${icon(it.quran ? 'book' : 'beads')}</span>
      <span class="dhikr-row-text"><span class="dhikr-row-ar" lang="ar" dir="rtl"></span><b></b><small></small></span>
      <span class="dhikr-row-end"><span class="dhikr-badge"></span></span>`;
    b.querySelector('.dhikr-row-ar').textContent = it.ar || steps[0].ar;
    b.querySelector('b').textContent = it.name || (it.tr || it.en).replace(/^[A-Z][a-z‘’']+( [A-Z][a-z‘’']+)?: /, '').split(/[.,:;(]/)[0].trim();
    b.querySelector('small').textContent = detail ?? (it.when ? `${it.when} · ${it.src}` : it.src);
    b.querySelector('.dhikr-badge').textContent = badge;
    b.onclick = onOpen;
    li.append(b);
    if (extras.length) { li.classList.add('with-extra'); li.append(...extras); }
    return li;
  }
  const smallBtn = (name, label, onClick) => {
    const b = document.createElement('button');
    b.className = 'icon-only mine-btn';
    setIcon(b, name);
    b.setAttribute('aria-label', label);
    b.title = label;
    b.onclick = onClick;
    return b;
  };

  // ---- For your needs ----
  const entriesOf = (n) => n.items.map((id) => data.items.find((x) => x.id === id)).filter(Boolean);
  function renderNeeds() {
    $('needsGrid').replaceChildren(...data.needs.map((n) => {
      const b = document.createElement('button');
      b.className = 'need-btn';
      b.setAttribute('aria-pressed', String(need === n.id));
      b.innerHTML = `<span class="need-icon">${icon(n.icon)}</span><b></b><small></small>`;
      b.querySelector('b').textContent = n.name;
      b.querySelector('small').textContent = `${n.items.length} ${n.items.length === 1 ? 'dhikr' : 'adhkar'}`;
      b.onclick = () => { need = need === n.id ? '' : n.id; renderNeeds(); if (need) $('needPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
      return b;
    }));
    const n = data.needs.find((x) => x.id === need);
    $('needPanel').hidden = !n;
    if (!n) return;
    $('needName').textContent = n.name;
    $('needList').replaceChildren(...entriesOf(n).map((it) => row(it)));
  }
  $('needClose').onclick = () => { need = ''; renderNeeds(); };
  $('needListen').onclick = () => {
    const n = data?.needs.find((x) => x.id === need);
    if (!n) return;
    listen({
      title: n.name, items: needItems(entriesOf(n), reciter()), artist: 'Adhkar for your needs',
      source: { label: 'Recitation:', name: `Hisn al-Muslim (hisnmuslim.com) and ${reciterName()} (everyayah.com)`, url: 'https://hisnmuslim.com' },
    }, { autoplay: true });
  };

  // ---- My adhkar: bundles of ayat ----
  let parts = []; // the bundle being made: [{ surah, from, to }]
  $('mineSurah').replaceChildren(...SURAHS.map(([name, n], i) => Object.assign(document.createElement('option'), { value: String(i + 1), textContent: `${i + 1}. ${name} (${n} ayat)` })));
  const range = () => ({ surah: Number($('mineSurah').value), from: Number($('mineFrom').value), to: Number($('mineTo').value) });
  function renderHint() {
    const max = SURAHS[Number($('mineSurah').value) - 1][1];
    $('mineFrom').max = String(max); $('mineTo').max = String(max);
    $('mineHint').textContent = `${SURAHS[Number($('mineSurah').value) - 1][0]} has ${max} ayat. A bundle holds up to ${MAX_AYAT}.`;
  }
  $('mineSurah').onchange = () => { $('mineFrom').value = '1'; $('mineTo').value = '1'; renderHint(); $('mineMsg').textContent = ''; };
  $('mineFrom').oninput = () => { if (Number($('mineTo').value) < Number($('mineFrom').value)) $('mineTo').value = $('mineFrom').value; };
  renderHint();

  function renderParts() {
    $('mineParts').replaceChildren(...parts.map((p, k) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('span'), { textContent: refOf(p.surah, p.from, p.to) }));
      li.append(smallBtn('close', `Take out ${refOf(p.surah, p.from, p.to)}`, () => { parts.splice(k, 1); renderParts(); }));
      return li;
    }));
    $('mineParts').hidden = !parts.length;
    $('mineAdd').querySelector('span').textContent = parts.length ? `Save bundle (${plural(countOf(parts), 'ayah')})`.replace('ayahs', 'ayat') : 'Save bundle';
  }
  $('minePart').onclick = () => {
    const p = range(), err = checkRange(p) || checkBundle({ parts: [...parts, p] });
    $('mineMsg').textContent = err;
    if (err) return;
    parts.push(p); renderParts();
    $('mineMsg').textContent = `Added ${refOf(p.surah, p.from, p.to)}. Add more ayat, or save the bundle.`;
  };
  renderParts();

  // A bundle's ayat with their text: kept in the bundle; older entries get it from the text service.
  async function ayatFor(it) {
    if (it.ayat) return it.ayat;
    const list = ayatOf(it.parts);
    const texts = await Promise.all(list.map((x) => ayahText(x.s, x.a)));
    return list.map((x, i) => ({ ...x, ...texts[i] }));
  }
  async function readBundle(it) {
    try {
      listen({
        title: it.name, items: bundleItems(await ayatFor(it), reciter()), artist: 'My adhkar',
        source: { label: 'Text: api.alquran.cloud (Uthmani, Saheeh International) · Recitation:', name: `${reciterName()}, everyayah.com`, url: 'https://everyayah.com' },
      });
    } catch {
      $('mineMsg').textContent = 'The ayat could not be loaded. Check your connection and try again.';
    }
  }

  function renderMine() {
    const mine = loadMine();
    $('myAdhkarList').hidden = !mine.length;
    $('myAdhkarList').replaceChildren(...mine.map((it) => row(it, {
      onOpen: () => readBundle(it),
      detail: `${it.parts.map((p) => refOf(p.surah, p.from, p.to)).join(' · ')} · ${plural(countOf(it.parts), 'ayah').replace('ayahs', 'ayat')}`,
      extras: [
        smallBtn('beads', `Count ${it.name} in the counter`, () => openDhikr(it.id)),
        smallBtn('trash', `Remove ${it.name}`, () => {
          if (!confirm(`Remove “${it.name}” from your adhkar?`)) return;
          saveMine(loadMine().filter((x) => x.id !== it.id)); renderMine();
        }),
      ],
    })));
  }
  $('mineForm').onsubmit = async (e) => {
    e.preventDefault();
    // Nothing added yet: the range chosen above is the bundle.
    const b = { parts: parts.length ? [...parts] : [range()], n: $('mineN').value.trim() ? Number($('mineN').value) : null, name: $('mineName').value };
    const err = checkBundle(b);
    $('mineMsg').textContent = err;
    if (err) return;
    $('mineAdd').disabled = true;
    $('mineMsg').textContent = 'Getting the ayat…';
    try {
      const list = ayatOf(b.parts);
      const texts = await Promise.all(list.map((x) => ayahText(x.s, x.a)));
      const it = makeMine(b, texts);
      saveMine([it, ...loadMine()]);
      parts = []; renderParts(); renderMine();
      $('mineName').value = ''; $('mineN').value = '';
      $('mineMsg').textContent = `Saved “${it.name}”. Tap it to read and listen, or the beads to count it.`;
      readBundle(it);
    } catch {
      $('mineMsg').textContent = 'The ayat could not be loaded. Check your connection and try again.';
    }
    $('mineAdd').disabled = false;
  };

  async function show() {
    renderMine();
    if (data) return;
    try {
      data = (await import('./dhikr.json')).default;
      renderNeeds();
    } catch {
      $('needsMsg').textContent = 'The adhkar could not be loaded. Check your connection and open this page again.';
    }
  }
  return { show };
}
