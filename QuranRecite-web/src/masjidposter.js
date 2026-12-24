// The poster for the masjid's door: its name and a QR code to its page, as an A4 picture to print, in the chosen
// language.
import { drawQR } from './qrdraw.js';
import { t, getLang } from './masjidtext.js';

const W = 1654, H = 2339; // A4 at 200 dots an inch
const FONT = { en: '"Plus Jakarta Sans", sans-serif', hi: '"Noto Sans Devanagari", sans-serif', ur: '"Noto Nastaliq Urdu", serif' };

/** Centred text in at most `max` lines, made smaller until it fits. Returns the y after it. */
function centred(ctx, text, y, { size, weight = 700, family, colour, max = 2, width = W - 260, lead = 1.25 }) {
  let lines;
  for (let s = size; ; s -= 4) {
    ctx.font = `${weight} ${s}px ${family}`;
    lines = [''];
    for (const w of String(text).split(/\s+/)) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${w}` : w;
      if (ctx.measureText(next).width <= width || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(w);
    }
    if ((lines.length <= max && lines.every((l) => ctx.measureText(l).width <= width)) || s <= 36) { size = s; break; }
  }
  ctx.fillStyle = colour;
  for (const l of lines) { ctx.fillText(l, W / 2, y + size * lead * 0.8); y += size * lead; }
  return y;
}

/** Returns a canvas. url: the masjid's page. */
export async function drawPoster(m, url) {
  const lang = getLang(), family = FONT[lang], lead = lang === 'ur' ? 2.1 : 1.3;
  // The masjid's own name may be in any of the three scripts, whatever the poster's language.
  const nameFont = `Fraunces, "Noto Sans Devanagari", "Noto Nastaliq Urdu", serif`;
  await Promise.all([document.fonts.load(`700 60px ${family}`, t('pScan')), document.fonts.load(`700 60px ${nameFont}`, m.name), document.fonts.load(`500 40px ${family}`, t('pHow'))]).catch(() => {});
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1F6B42'; ctx.fillRect(0, 0, W, 660);
  ctx.textAlign = 'center';
  ctx.direction = lang === 'ur' ? 'rtl' : 'ltr';
  const nameLead = /[\u0600-\u06ff]/.test(m.name) ? 2 : 1.2;
  let y = centred(ctx, m.name, 170, { size: 120, family: nameFont, colour: '#fff', lead: nameLead });
  centred(ctx, [m.address, m.city].filter(Boolean).join(', '), y + 25, { size: 46, weight: 500, family: '"Plus Jakarta Sans", "Noto Sans Devanagari", "Noto Nastaliq Urdu", sans-serif', colour: '#DDF0E4', lead: /[\u0600-\u06ff]/.test(`${m.address}${m.city}`) ? 2 : 1.4 });
  y = centred(ctx, t('pScan'), 730, { size: 84, family, colour: '#123D27', lead, max: 2 });
  const size = 900;
  drawQR(ctx, url, (W - size) / 2, y + 10, size);
  y = centred(ctx, t('pHow'), y + size + 30, { size: 46, weight: 500, family, colour: '#17261E', lead: Math.max(1.5, lead) });
  centred(ctx, t('pFollow'), y, { size: 46, weight: 500, family, colour: '#17261E', lead: Math.max(1.5, lead) });
  ctx.direction = 'ltr';
  ctx.font = '700 38px "Plus Jakarta Sans", sans-serif'; ctx.fillStyle = '#1F6B42'; ctx.fillText('Read Quran', W / 2, H - 70);
  return c;
}
