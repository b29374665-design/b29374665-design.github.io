// TEMPORARY review helper (feat/hero-motion): screenshots of index.html in several sizes and modes, a hero video, console errors and frame timing.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync, readdirSync, renameSync } from 'node:fs';
mkdirSync('out/shots', { recursive: true }); mkdirSync('out/video', { recursive: true });
const url = 'http://127.0.0.1:8080/index.html';
const browser = await chromium.launch();
const log = [];
async function open(name, opts, q = '') {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/goatcounter|gc\.zgo|ERR_FAILED|ERR_NAME|fonts\.g/.test(m.text() + (m.location().url || ''))) log.push(`[${name}] ${m.type()}: ${m.text()}`) });
  page.on('pageerror', e => log.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(url + q, { waitUntil: 'load' });
  return { ctx, page };
}
const shot = (page, f, o = {}) => page.screenshot({ path: `out/shots/${f}.png`, ...o });
// desktop light, timeline of the hero
{
  const { ctx, page } = await open('desktop', { viewport: { width: 1440, height: 900 } });
  for (const t of [600, 2500, 4500, 9000]) { await page.waitForTimeout(t === 600 ? 600 : t - (t === 2500 ? 600 : t === 4500 ? 2500 : 4500)); await shot(page, `desktop-${t}ms`); }
  // frame timing over 3 s
  const ft = await page.evaluate(() => new Promise(r => { const a = []; let l = 0; function f(n) { if (l) a.push(n - l); l = n; if (a.length < 180) requestAnimationFrame(f); else { a.sort((x, y) => x - y); r({ median: a[90].toFixed(1), p95: a[171].toFixed(1), max: a[179].toFixed(1) }) } } requestAnimationFrame(f) }));
  log.push(`[desktop] frame ms ${JSON.stringify(ft)}`);
  log.push(`[desktop] painted px ${JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.ip-air')].map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, mx = 0; for (let i = 3; i < d.length; i += 4) { if (d[i]) n++; if (d[i] > mx) mx = d[i] } return { cls: c.className, w: c.width, h: c.height, painted: n, maxAlpha: mx } })))}`);
  log.push(`[desktop] canvases ${await page.evaluate(() => document.querySelectorAll('.ip-air').length)}, ping on ${await page.evaluate(() => !!document.querySelector('.ip-ping.on'))}`);
  // scroll reveal: jump to Why EHS, catch mid-transition and after
  await page.evaluate(() => document.getElementById('why-ehs').scrollIntoView());
  await page.waitForTimeout(250); await shot(page, 'desktop-reveal-mid');
  await page.waitForTimeout(1600); await shot(page, 'desktop-reveal-done');
  log.push(`[desktop] still hidden after reveal: ${await page.evaluate(() => [...document.querySelectorAll('#why-ehs .rv:not(.rv-in)')].length)}`);
  await page.evaluate(() => document.getElementById('licenses').scrollIntoView()); await page.waitForTimeout(1600); await shot(page, 'desktop-licenses');
  await ctx.close();
}
// English desktop
{ const { ctx, page } = await open('desktop-en', { viewport: { width: 1440, height: 900 } }, '?lang=en'); await page.waitForTimeout(8000); await shot(page, 'desktop-en'); await ctx.close(); }
// dark
{ const { ctx, page } = await open('dark', { viewport: { width: 1440, height: 900 }, colorScheme: 'dark' }); await page.waitForTimeout(8000); await shot(page, 'desktop-dark'); await ctx.close(); }
// phones
for (const w of [390, 320]) {
  const { ctx, page } = await open('m' + w, { viewport: { width: w, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.waitForTimeout(8000); await shot(page, `mobile-${w}`); await shot(page, `mobile-${w}-full-hero`, { clip: { x: 0, y: 0, width: w, height: await page.evaluate(() => document.querySelector('.ip-hero').offsetHeight) } });
  const ft = await page.evaluate(() => new Promise(r => { const a = []; let l = 0; function f(n) { if (l) a.push(n - l); l = n; if (a.length < 120) requestAnimationFrame(f); else { a.sort((x, y) => x - y); r({ median: a[60].toFixed(1), p95: a[114].toFixed(1) }) } } requestAnimationFrame(f) }));
  log.push(`[m${w}] frame ms ${JSON.stringify(ft)}`);
  await ctx.close();
}
// reduced motion: no canvases, everything visible
{ const { ctx, page } = await open('reduced', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); await page.waitForTimeout(1500); await shot(page, 'reduced-motion');
  log.push(`[reduced] canvases ${await page.evaluate(() => document.querySelectorAll('.ip-air').length)}, rv-on ${await page.evaluate(() => document.getElementById('cv').classList.contains('rv-on'))}`); await ctx.close(); }
// JS off: content visible
{ const { ctx, page } = await open('nojs', { viewport: { width: 1440, height: 900 }, javaScriptEnabled: false }); await page.waitForTimeout(800); await shot(page, 'no-js-full', { fullPage: true }); await ctx.close(); }
// hero video (for the GIF)
for (const [n, w, h, scheme] of [['hero-desktop', 1280, 720, 'light'], ['hero-dark', 1280, 720, 'dark'], ['hero-mobile', 390, 760, 'light']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, recordVideo: { dir: 'out/video', size: { width: w, height: h } } });
  const page = await ctx.newPage(); await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(11000);
  const v = page.video(); await ctx.close(); renameSync(await v.path(), `out/video/${n}.webm`);
}
writeFileSync('out/log.txt', log.join('\n') + '\n');
console.log(log.join('\n'));
await browser.close();
