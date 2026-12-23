// Builds the supporters' alternative app icons (public/icons/): the app's icon in each theme's colours, as SVG,
// PNGs (180 for iPhone, 192 and 512 for Android) and a web manifest per icon. Run: node tools/build_icons.mjs
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const here = (p) => new URL(`../${p}`, import.meta.url);
const base = readFileSync(here('public/icon.svg'), 'utf8');
const manifest = JSON.parse(readFileSync(here('public/manifest.webmanifest'), 'utf8'));
// id: [gradient from, gradient to (also the star's fill), theme colour]; the gold star and the word stay as they are
const ICONS = {
  midnight: ['#3A5DB0', '#14254F', '#2B4C9B'],
  rose: ['#C9668B', '#7E2849', '#B4436C'],
  desert: ['#1FA198', '#0B5652', '#12807A'],
  dusk: ['#8A6BC6', '#45307A', '#6D4AA8'],
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [id, [from, to, theme]] of Object.entries(ICONS)) {
  const svg = base.replace('#22774C', from).replaceAll('#0C3A26', to);
  writeFileSync(here(`public/icons/${id}.svg`), svg);
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    // iPhone rounds the corners itself; the 180 px icon is drawn square (the rounded corners would show as black).
    const body = size === 180 ? svg.replaceAll('rx="112"', 'rx="0"') : svg;
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${body}`);
    writeFileSync(here(`public/icons/${id}-${size}.png`), await page.screenshot({ omitBackground: true }));
  }
  writeFileSync(here(`public/icons/${id}.webmanifest`), `${JSON.stringify({ ...manifest, start_url: '../', scope: '../', theme_color: theme,
    icons: [{ src: `${id}-192.png`, sizes: '192x192', type: 'image/png' }, { src: `${id}-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${id}.svg`, sizes: 'any', type: 'image/svg+xml' }] }, null, 2)}\n`);
}
await browser.close();
console.log('icons:', Object.keys(ICONS).join(', '));
