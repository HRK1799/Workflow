// Nightly: renders today's Daily Ayah wallpaper from the built site into dist/wallpaper/today.png (1290 x 2796, an
// iPhone's screen), for the iPhone Shortcuts automation. Usage: node tools/render-wallpaper.mjs <site url> <out.png> [YYYY-MM-DD]
import { chromium } from 'playwright';

const [site, out, date] = process.argv.slice(2);
const day = date || new Date().toLocaleDateString('en-CA', { timeZone: process.env.WALLPAPER_TZ || 'Asia/Karachi' });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1290, height: 2796 }, deviceScaleFactor: 1 });
await page.goto(`${site.replace(/\/$/, '')}/wallpaper.html?date=${day}&w=1290&h=2796`);
await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 });
await page.locator('#wall').screenshot({ path: out });
console.log(`wallpaper for ${day}: ${await page.evaluate(() => document.body.dataset.ready)} -> ${out}`);
await browser.close();
