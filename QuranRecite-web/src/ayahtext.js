// The ayah's text (Uthmani script) and an English translation (Saheeh International), from the public
// api.alquran.cloud. Never typed in: the app only passes surah and ayah numbers. Cached in memory per visit.
const API = 'https://api.alquran.cloud/v1/ayah';
const cache = new Map();
let basmala = null;

async function fetchAyah(surah, ayah) {
  const res = await fetch(`${API}/${surah}:${ayah}/editions/quran-uthmani,en.sahih`);
  if (!res.ok) throw new Error(`text service ${res.status}`);
  const { data } = await res.json();
  const clean = (t) => t.replace(/\uFEFF/g, '').trim(); // the source starts some texts with a byte-order mark
  return { arabic: clean(data[0].text), translation: clean(data[1].text) };
}

/** The source writes the Bismillah before the first ayah of each surah (but 1 and 9); show the ayah alone. */
async function stripBasmala(surah, ayah, arabic) {
  if (ayah !== 1 || surah === 1 || surah === 9) return arabic;
  basmala ??= (await fetchAyah(1, 1)).arabic;
  return arabic.startsWith(basmala) ? arabic.slice(basmala.length).trim() : arabic;
}

/** { arabic, translation } of one ayah. */
export async function ayahText(surah, ayah) {
  const key = `${surah}:${ayah}`;
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      const t = await fetchAyah(surah, ayah);
      return { ...t, arabic: await stripBasmala(surah, ayah, t.arabic) };
    })().catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
}
