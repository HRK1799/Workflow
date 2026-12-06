// The Adhkar page (from More): the morning and evening adhkar (adhkarview.js), adhkar for a need (illness, worry,
// travel…) from the Dhikr library, each with its source, and "My adhkar": ayat the reciter chooses from the Quran.
// Every entry opens in the Dhikr counter.
import { icon, setIcon } from './icons.js';
import { SURAHS } from './quran.js';
import { ayahText } from './ayahtext.js';
import { stepsOf } from './dhikr.js';
import { loadMine, saveMine, checkRange, makeMine, MAX_AYAT } from './myadhkar.js';

const $ = (id) => document.getElementById(id);

/** openDhikr(id): opens an entry in the Dhikr counter. */
export function initAdhkarPage({ openDhikr }) {
  let data = null;
  let need = '';

  // A row like the Dhikr library's: the Arabic, a short name, when to say it, and its source.
  function row(it, extra = null) {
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
    b.querySelector('small').textContent = it.when ? `${it.when} · ${it.src}` : it.src;
    b.querySelector('.dhikr-badge').textContent = badge;
    b.onclick = () => openDhikr(it.id);
    li.append(b);
    if (extra) { li.classList.add('with-extra'); li.append(extra); }
    return li;
  }

  // ---- For your needs ----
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
    $('needList').replaceChildren(...n.items.map((id) => data.items.find((x) => x.id === id)).filter(Boolean).map((it) => row(it)));
  }
  $('needClose').onclick = () => { need = ''; renderNeeds(); };

  // ---- My adhkar from the Quran ----
  $('mineSurah').replaceChildren(...SURAHS.map(([name, n], i) => Object.assign(document.createElement('option'), { value: String(i + 1), textContent: `${i + 1}. ${name} (${n} ayat)` })));
  const choice = () => ({
    surah: Number($('mineSurah').value), from: Number($('mineFrom').value), to: Number($('mineTo').value),
    n: $('mineN').value.trim() ? Number($('mineN').value) : null, name: $('mineName').value,
  });
  function renderHint() {
    const max = SURAHS[Number($('mineSurah').value) - 1][1];
    $('mineFrom').max = String(max); $('mineTo').max = String(max);
    $('mineHint').textContent = `${SURAHS[Number($('mineSurah').value) - 1][0]} has ${max} ayat. Up to ${MAX_AYAT} at a time.`;
  }
  $('mineSurah').onchange = () => { $('mineFrom').value = '1'; $('mineTo').value = '1'; renderHint(); $('mineMsg').textContent = ''; };
  $('mineFrom').oninput = () => { if (Number($('mineTo').value) < Number($('mineFrom').value)) $('mineTo').value = $('mineFrom').value; };
  renderHint();

  function renderMine() {
    const mine = loadMine();
    $('mineList').hidden = !mine.length;
    $('mineList').replaceChildren(...mine.map((it) => {
      const del = document.createElement('button');
      del.className = 'icon-only mine-del';
      setIcon(del, 'trash');
      del.setAttribute('aria-label', `Remove ${it.name}`);
      del.onclick = () => {
        if (!confirm(`Remove “${it.name}” from your adhkar?`)) return;
        saveMine(loadMine().filter((x) => x.id !== it.id)); renderMine();
      };
      return row(it, del);
    }));
  }
  $('mineForm').onsubmit = async (e) => {
    e.preventDefault();
    const c = choice(), err = checkRange(c);
    $('mineMsg').textContent = err;
    if (err) return;
    $('mineAdd').disabled = true;
    $('mineMsg').textContent = 'Getting the ayat…';
    try {
      const texts = await Promise.all(Array.from({ length: c.to - c.from + 1 }, (_, i) => ayahText(c.surah, c.from + i)));
      const it = makeMine(c, texts);
      saveMine([it, ...loadMine()]);
      renderMine();
      $('mineName').value = ''; $('mineN').value = '';
      $('mineMsg').textContent = `Added “${it.name}”. Opening it in the counter.`;
      openDhikr(it.id);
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
