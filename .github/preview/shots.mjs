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
  { let prev = 0; for (const t of [1500, 3500, 5500, 7000, 9500]) { await page.waitForTimeout(t - prev); prev = t; await shot(page, `desktop-${t}ms`); } }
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

// new parts: live illustrations, methods toggle, footer
for (const [nm, vp, scheme, q] of [['d', { width: 1440, height: 900 }, 'light', ''], ['dk', { width: 1440, height: 900 }, 'dark', ''], ['en', { width: 1440, height: 900 }, 'light', '?lang=en'], ['m', { width: 390, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'light', '']]) {
  const { ctx, page } = await open('parts-' + nm, { viewport: vp, colorScheme: scheme }, q);
  await page.waitForTimeout(1200);
  log.push(`[parts-${nm}] live illustrations ${await page.evaluate(() => document.querySelectorAll('.illu-live').length)}`);
  const go = async (sel, block = 'center') => page.evaluate(([s, b]) => document.querySelector(s).scrollIntoView({ block: b }), [sel, block]);
  await go('#research .paper');
  if (nm === 'd') { await page.waitForTimeout(900); await shot(page, `${nm}-paper-drawing`); await page.waitForTimeout(3000); } else await page.waitForTimeout(3900);
  await shot(page, `${nm}-paper`);
  if (nm === 'd') { await page.waitForTimeout(3000); await shot(page, `${nm}-paper-idle`); await page.locator('#research .paper .illu-live').screenshot({ path: `out/shots/${nm}-laptop-zoom.png` }); }
  if (nm === 'd' || nm === 'dk') log.push(`[parts-${nm}] paper text/illu width ${await page.evaluate(() => { const p = document.querySelector('#research .paper'); return [p.querySelector('.paper-text').offsetWidth, p.querySelector('.illu-card').offsetWidth] })}`);
  if (nm === 'dk') await page.locator('#research .paper').screenshot({ path: `out/shots/dk-paper-card.png` });
  await go('#work .illu-band');
  if (nm === 'd') { await page.waitForTimeout(1300); await shot(page, `${nm}-sofa-drawing`); await page.waitForTimeout(3400); } else await page.waitForTimeout(4700);
  await page.locator('#work .illu-band').screenshot({ path: `out/shots/${nm}-sofa.png` });
  if (nm === 'd') { await page.waitForTimeout(2600); await page.locator('#work .illu-band').screenshot({ path: `out/shots/${nm}-sofa-idle.png` }); }
  await go('#methods .intro-row'); await page.waitForTimeout(4200); await shot(page, `${nm}-methods`);
  if (nm === 'd') { await page.waitForTimeout(2500); await page.locator('#methods .illu-live').screenshot({ path: `out/shots/${nm}-hotplate-zoom.png` }); await page.hover('.methods-toggle'); await page.waitForTimeout(500); await page.locator('.methods-toggle').screenshot({ path: `out/shots/${nm}-toggle-hover.png` }); }
  log.push(`[parts-${nm}] drawn ${await page.evaluate(() => [...document.querySelectorAll('.illu-live')].map(s => s.className.baseVal).join(' | '))}`);
  await go('#contact', 'end'); await page.waitForTimeout(1800); await shot(page, `${nm}-footer`);
  if (nm === 'd') { await page.click('#contact .mc-btn.copy').catch(() => {}); await page.waitForTimeout(300); await page.locator('#contact .mail-card').screenshot({ path: `out/shots/${nm}-card-copied.png` }); }
  await ctx.close();
}
// copy with the Clipboard API refused
{ const { ctx, page } = await open('copy', { viewport: { width: 390, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) } }) });
  await page.evaluate(() => document.querySelector('#contact').scrollIntoView({ block: 'end' })); await page.waitForTimeout(800);
  await page.click('#contact .mc-btn.copy'); await page.waitForTimeout(250);
  log.push(`[copy] blocked API -> class "${await page.evaluate(() => document.querySelector('#contact .mc-btn.copy').className)}"`);
  await page.locator('#contact .mail-card').screenshot({ path: 'out/shots/m-card-copied.png' }); await ctx.close(); }
// first screen on phones
for (const [w, h] of [[390, 844], [390, 664], [320, 568], [360, 740]]) {
  const { ctx, page } = await open(`fs${w}x${h}`, { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.waitForTimeout(7000); await shot(page, `first-${w}x${h}`);
  log.push(`[fs${w}x${h}] ${await page.evaluate(() => { const c = document.querySelector('.ip-curve').getBoundingClientRect(), hr = document.querySelector('.ip-hero').getBoundingClientRect(), b = document.querySelector('.bar').getBoundingClientRect(), n = document.querySelector('.ip-note').getBoundingClientRect(); return `hero ${Math.round(hr.height)} curve ${Math.round(c.top)}-${Math.round(c.bottom)} note bottom ${Math.round(n.bottom)} bar top ${Math.round(b.top)}` })}`);
  await ctx.close(); }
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
writeFileSync('out/log.txt', log.join('\n') + '\n');
console.log(log.join('\n'));
await browser.close();
