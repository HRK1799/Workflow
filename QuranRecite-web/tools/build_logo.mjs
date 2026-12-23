// Builds the Read Quran logo everywhere it is used, from the one drawing below: public/icon.svg, the PWA icons
// (192, 512, maskable 512, Apple 180) and the Android launcher icons. Then run tools/build_icons.mjs for the
// theme icons. The word is اقرأ ("Read") in Amiri Quran (SIL Open Font License), drawn as a path so no font is needed.
// Run: node tools/build_logo.mjs
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const here = (p) => new URL(`../${p}`, import.meta.url);
const IQRA = 'M178 189.2Q182.1 179.8 183.2 188.8L187.6 235.8Q194.9 299.3 185.9 316.4Q184.6 318.7 183.8 317.5Q183 316.6 183 314.3Q183.4 298.1 180.7 278Q180.7 277.2 176.7 241.6L172.5 206.8Q172.1 203 173.2 200.3ZM195.5 162Q190.3 162.9 186.6 163.7Q182.8 164.4 180.7 165.2Q178.6 166 174.6 167.6Q170.6 169.2 164.6 171.9Q162.1 173.1 161 171.2Q158.7 167.7 168.4 161.8Q161.4 158.3 160.4 153.7Q158.9 145.7 166.9 134.7Q175 123.8 184 124.6Q189.7 125.1 189.2 131.1Q188.6 137 185.7 141Q183 144.9 181.1 142Q179 138.6 175.4 138.4Q171.5 138 169.4 140.7Q167.1 143.5 169.6 145.7Q175.9 151.6 188.4 152Q189.4 152 190.8 151.7Q192.2 151.4 194.2 151Q196.3 150.6 197.6 150.4Q198.9 150.1 199.7 150.1Q201.4 150.1 202 151.4Q202.6 152.6 202.2 153.5Q198.4 161.4 195.5 162ZM247.7 305.8 253.6 290.5Q255 287.4 256.1 289.3Q259.4 295.1 262.2 297.8Q265.3 300.4 269.5 300.4Q274.1 300.4 274.1 308.9Q274.1 317.3 269.5 317.7Q266.5 317.9 263.2 317.7Q262.6 317.7 262.2 318.9Q261.7 337.3 249.2 353.6Q236.7 369.9 226 371Q215.3 372.2 208 370.5Q204.3 369.5 199.6 367.8Q194.9 366.1 189.4 363.2Q187.8 362.6 187.6 361.6Q187.2 360.3 188 359.9Q188.8 359.3 189.9 359.7Q202.4 362.8 211.8 360.9Q221.6 358.8 230.5 353.1Q239.4 347.4 247.7 338.4Q254.6 330.6 256.3 322.9Q256.7 317.9 248.4 309.8Q246.9 308.3 247.7 305.8ZM291.4 239.3Q293.9 239.3 297.5 242.3Q314.8 257.3 313.8 280.3Q313.3 292.4 307.9 299.5Q293.7 317.7 269.3 317.7Q266.9 317.7 265.7 313.3Q265.1 311.2 265.2 308.9Q265.3 306.6 265.7 304.7Q266.5 300.8 269.3 300.4Q293.3 298.7 305.4 286.6Q304.8 280.7 303.7 279.2Q302.3 277 301.4 277.4Q300.6 277.6 300.4 278.2Q297.2 286.6 290.4 288.2Q269.3 292.8 271.1 271.9Q271.8 261.9 278.7 250.4Q285.3 239.3 291.4 239.3ZM285.1 260Q280.9 260.2 279.9 267.5Q279.9 268.6 280.1 268.6Q283.9 269.8 288 269.2Q291.8 268.6 293.1 266.7Q288.7 259.6 285.1 260ZM296.8 195.9Q297.2 195.3 298.3 195.5Q301.6 196.9 304.6 198.6Q307.7 200.3 310.4 202.6Q311.2 203.4 310.6 204.2L302.3 217.4Q302 218 300.8 217Q300.2 216.4 297.8 215Q295.4 213.6 291 211.1L284.5 221.2Q283.9 222 282.8 221Q282 220.5 279 218.5Q276.1 216.6 270.7 213.4Q269.9 213 270.5 212.4L278.9 199.7Q279.3 199.2 280.3 199.4Q283.2 200.3 285.7 201.9Q288.3 203.4 290.6 205.1ZM343 189.2Q347 179.8 348.2 188.8L352.6 235.8Q359.9 299.3 350.9 316.4Q349.5 318.7 348.8 317.5Q348 316.6 348 314.3Q348.4 298.1 345.7 278Q345.7 277.2 341.7 241.6L337.4 206.8Q337.1 203 338.2 200.3Z';
const star = (r, attrs) => { const s = (r * 0.82).toFixed(1), rx = (r * 0.05).toFixed(1);
  return `<g transform="translate(256 256)" ${attrs}><rect x="-${s}" y="-${s}" width="${2 * s}" height="${2 * s}" rx="${rx}"/>`
    + `<rect x="-${s}" y="-${s}" width="${2 * s}" height="${2 * s}" rx="${rx}" transform="rotate(45)"/></g>`; };
/** The mark (star and word) on the 512 grid, scaled about the centre by k; bg: the tile's corner radius, or null. */
export const logo = ({ k = 1, rx = 112, bg = true } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#22774C"/><stop offset="1" stop-color="#0C3A26"/></linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.38" r="0.5"><stop offset="0" stop-color="#F7D98B" stop-opacity="0.35"/><stop offset="1" stop-color="#F7D98B" stop-opacity="0"/></radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8DE95"/><stop offset="1" stop-color="#D9A845"/></linearGradient>
    <linearGradient id="page" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF8E7"/><stop offset="1" stop-color="#F3E2BC"/></linearGradient>
  </defs>
  ${bg ? `<rect width="512" height="512" rx="${rx}" fill="url(#g)"/><rect width="512" height="512" rx="${rx}" fill="url(#glow)"/>` : ''}
  <g transform="translate(256 256) scale(${k}) translate(-256 -256)">
    ${star(190, 'fill="#0C3A26" fill-opacity="0.35"')}
    ${star(190, 'fill="none" stroke="url(#gold)" stroke-width="14" stroke-linejoin="round"')}
    <path d="${IQRA}" fill="url(#page)"/>
  </g>
</svg>
`;

writeFileSync(here('public/icon.svg'), logo());
const browser = await chromium.launch();
const page = await browser.newPage();
async function png(svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  writeFileSync(here(file), await page.screenshot({ omitBackground: true }));
}
await png(logo(), 192, 'public/icon-192.png');
await png(logo(), 512, 'public/icon-512.png');
await png(logo({ rx: 0, k: 0.78 }), 512, 'public/icon-maskable-512.png'); // the mark inside the 80% safe zone
await png(logo({ rx: 0 }), 180, 'public/apple-touch-icon.png'); // iPhone rounds the corners itself
// Android: legacy and round icons (48 dp), and the adaptive icon's foreground (108 dp, mark inside the 66 dp safe zone).
const res = '../QuranRecite-android/app/src/main/res';
for (const [d, m] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  mkdirSync(here(`${res}/mipmap-${d}`), { recursive: true });
  await png(logo({ rx: 112 * 0.9, k: 0.98 }), 48 * m, `${res}/mipmap-${d}/ic_launcher.png`);
  await png(logo({ rx: 256 }), 48 * m, `${res}/mipmap-${d}/ic_launcher_round.png`);
  await png(logo({ bg: false, k: 0.6 }), 108 * m, `${res}/mipmap-${d}/ic_launcher_foreground.png`);
}
await browser.close();
console.log('logo built');
