// The Daily Ayah wallpaper, drawn on a canvas: the ayah (from the published text, never typed in), its translation
// and its reference, below the lock screen's clock. The same drawing serves "Save today's wallpaper" in the app and
// the image published each night for the iPhone Shortcuts automation.
const FONT_AR = "'Amiri Quran', 'Noto Naskh Arabic', 'Geeza Pro', serif"; // Amiri Quran: made for Quranic marks
/** Pause (waqf) marks come as their own space-separated items: keep each with the word before it. */
export const gluePauseMarks = (text) => text.replace(/\s+([\u06D6-\u06DC\u06E9]+)(?=\s|$)/g, '\u2009$1');
const FONT_EN = "system-ui, -apple-system, 'Segoe UI', sans-serif";

/**
 * Waits for the Arabic fonts to be ready for this exact text. Google Fonts serves each font in character-range
 * pieces, so the text itself must be named, and only after the page's font stylesheet has loaded.
 */
async function loadFonts(text) {
  if (!document.fonts?.load) return;
  const sheets = [...document.querySelectorAll('link[rel=stylesheet][href*="fonts.googleapis.com"]')];
  await Promise.all(sheets.map((l) => (l.sheet ? null : new Promise((r) => { l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }); setTimeout(r, 8000); }))));
  await Promise.all([
    document.fonts.load("400 64px 'Amiri Quran'", text),
    document.fonts.load("600 64px 'Noto Naskh Arabic'", text),
  ]).catch(() => {});
  await document.fonts.ready;
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(/[ \t\n]+/).filter(Boolean); // a thin space (pause mark) does not break a line
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxWidth && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** Draws on `canvas` (its width and height set here). ayah: { arabic, translation, ref }. */
export async function drawWallpaper(canvas, ayah, width, height) {
  await loadFonts(ayah.arabic);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, width * 0.4, height);
  g.addColorStop(0, '#2E8B57');
  g.addColorStop(0.55, '#1F6B42');
  g.addColorStop(1, '#0F2E1F');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  // A soft arch, as on a mihrab.
  ctx.strokeStyle = 'rgba(255,218,185,0.16)';
  ctx.lineWidth = width * 0.004;
  ctx.beginPath();
  ctx.moveTo(width * 0.12, height * 0.9);
  ctx.lineTo(width * 0.12, height * 0.48);
  ctx.quadraticCurveTo(width * 0.5, height * 0.22, width * 0.88, height * 0.48);
  ctx.lineTo(width * 0.88, height * 0.9);
  ctx.stroke();

  const margin = width * 0.1;
  const maxW = width - 2 * margin;
  let arSize = width * 0.075;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  let lines;
  for (;;) {
    ctx.font = `400 ${arSize}px ${FONT_AR}`;
    lines = wrap(ctx, gluePauseMarks(ayah.arabic), maxW);
    if (lines.length * arSize * 1.9 < height * 0.3 || arSize < width * 0.035) break;
    arSize *= 0.9;
  }
  const enSize = Math.max(width * 0.032, arSize * 0.45);
  ctx.font = `400 ${enSize}px ${FONT_EN}`;
  const enLines = wrap(ctx, ayah.translation, maxW);
  const blockH = lines.length * arSize * 1.9 + height * 0.03 + Math.min(enLines.length, 6) * enSize * 1.45;
  let y = Math.max(height * 0.36, height * 0.6 - blockH / 2);
  ctx.font = `400 ${arSize}px ${FONT_AR}`;
  for (const l of lines) { y += arSize * 1.9; ctx.fillText(l, width / 2, y); }
  y += height * 0.03;
  ctx.direction = 'ltr';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `400 ${enSize}px ${FONT_EN}`;
  for (const l of enLines.slice(0, 6)) { y += enSize * 1.45; ctx.fillText(l, width / 2, y); }
  ctx.fillStyle = '#FFDAB9';
  ctx.font = `600 ${enSize * 0.85}px ${FONT_EN}`;
  ctx.fillText(ayah.ref, width / 2, height * 0.93);
  return canvas;
}

export const canvasBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
