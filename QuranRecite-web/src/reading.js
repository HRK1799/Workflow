// Reading comfort: the size of the Quran text and whether translations show. Kept on this phone and applied to
// every Quran text in the app (Recite, the Daily Ayah, follow-along) through a CSS variable and a body class.
export const SIZES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75];
export const DEFAULT_READING = { size: 2, translation: true };

/** The saved preferences, checked. */
export function loadReading(storage = globalThis.localStorage) {
  let r = null;
  try { r = JSON.parse(storage.getItem('reading') ?? 'null'); } catch { /* defaults */ }
  const size = Number.isInteger(r?.size) ? Math.max(0, Math.min(SIZES.length - 1, r.size)) : DEFAULT_READING.size;
  return { size, translation: r?.translation !== false };
}
export function saveReading(r, storage = globalThis.localStorage) {
  try { storage.setItem('reading', JSON.stringify(r)); } catch { /* this visit only */ }
}
/** One step bigger (+1) or smaller (-1), within the range. */
export const stepSize = (r, delta) => ({ ...r, size: Math.max(0, Math.min(SIZES.length - 1, r.size + delta)) });
/** The size as a percentage label, e.g. "115%". */
export const sizeLabel = (r) => `${Math.round(SIZES[r.size] * 100)}%`;

/** Applies the preferences to the page. */
export function applyReading(r, doc = globalThis.document) {
  doc.documentElement.style.setProperty('--quran-scale', String(SIZES[r.size]));
  doc.body.classList.toggle('no-translation', !r.translation);
}
