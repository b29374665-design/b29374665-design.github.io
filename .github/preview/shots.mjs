// TEMPORARY review helper (isep-motion): screenshots of isep/ and rd/ in several sizes and modes, console errors and frame timing.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('out/shots', { recursive: true });
const base = 'http://127.0.0.1:8080/';
const browser = await chromium.launch();
const log = [];
const M = { deviceScaleFactor: 2, isMobile: true, hasTouch: true };
async function open(name, opts, path) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/goatcounter|gc\.zgo|ERR_FAILED|ERR_NAME|fonts\.g/.test(m.text() + (m.location().url || ''))) log.push(`[${name}] ${m.type()}: ${m.text()}`) });
  page.on('pageerror', e => log.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(base + path, { waitUntil: 'load' });
  return { ctx, page };
}
const shot = (page, f, o = {}) => page.screenshot({ path: `out/shots/${f}.png`, ...o });
const el = async (page, sel, f) => { try { await page.locator(sel).first().screenshot({ path: `out/shots/${f}.png`, timeout: 8000 }) } catch (e) { log.push(`[shot ${f}] failed: ${e.message.split('\n')[0]}`) } };
const go = (page, sel, block = 'center') => page.evaluate(([s, b]) => document.querySelector(s).scrollIntoView({ block: b }), [sel, block]);
// ISEP desktop hero timeline
{
  const { ctx, page } = await open('isep-d', { viewport: { width: 1440, height: 900 } }, 'isep/');
  await page.waitForTimeout(5500); await shot(page, 'isep-hero-5500ms'); await page.waitForTimeout(4000); await shot(page, 'isep-hero-9500ms');
  log.push(`[isep-d] canvases ${await page.evaluate(() => document.querySelectorAll('.ip-air').length)}, live ${await page.evaluate(() => document.querySelectorAll('.illu-live').length)}`);
  await ctx.close();
}
for (const [nm, path, vp, scheme] of [['isep-d', 'isep/', { width: 1440, height: 900 }, 'light'], ['isep-dk', 'isep/', { width: 1440, height: 900 }, 'dark'], ['isep-m', 'isep/', { width: 390, height: 800, ...M }, 'light'], ['isep-en', 'isep/?lang=en', { width: 1440, height: 900 }, 'light'],
  ['rd-d', 'rd/', { width: 1440, height: 900 }, 'light'], ['rd-dk', 'rd/', { width: 1440, height: 900 }, 'dark'], ['rd-m', 'rd/', { width: 390, height: 800, ...M }, 'light'], ['rd-en', 'rd/?lang=en', { width: 1440, height: 900 }, 'light']]) {
  const { ctx, page } = await open(nm, { viewport: vp, colorScheme: scheme }, path);
  await page.waitForTimeout(1200);
  await go(page, 'main .rag-card');
  if (nm === 'isep-d') { await page.waitForTimeout(700); await el(page, 'main .rag-card', `${nm}-rag-drawing`); await page.waitForTimeout(2600); } else await page.waitForTimeout(3300);
  await el(page, 'main .rag-card', `${nm}-rag`);
  log.push(`[${nm}] rag class "${await page.evaluate(() => document.querySelector('main .rag-card').className)}" run ${await page.evaluate(() => getComputedStyle(document.querySelector('main .rag-card .rag-dot')).getPropertyValue('--run'))}`);
  if (nm.startsWith('isep') && nm !== 'isep-en') {
    await go(page, '#research .paper'); await page.waitForTimeout(3900); await el(page, '#research .paper', `${nm}-paper`);
    await go(page, '#work .illu-band'); await page.waitForTimeout(4700); await el(page, '#work .illu-band', `${nm}-sofa`);
    await go(page, '#methods .intro-row'); await page.waitForTimeout(4000); await shot(page, `${nm}-methods`);
    await go(page, '#contact', 'end'); await page.waitForTimeout(1500); await shot(page, `${nm}-footer`);
    log.push(`[${nm}] live ${await page.evaluate(() => [...document.querySelectorAll('.illu-live')].map(s => s.className.baseVal).join(' | '))}`);
  }
  await ctx.close();
}
// first screen on a phone
for (const [w, h] of [[390, 844], [360, 740]]) {
  const { ctx, page } = await open(`isep-fs${w}`, { viewport: { width: w, height: h }, ...M }, 'isep/');
  await page.waitForTimeout(7000); await shot(page, `isep-first-${w}x${h}`);
  log.push(`[isep-fs${w}x${h}] ${await page.evaluate(() => { const c = document.querySelector('.ip-curve').getBoundingClientRect(), b = document.querySelector('.bar').getBoundingClientRect(); return `curve ${Math.round(c.top)}-${Math.round(c.bottom)} bar top ${Math.round(b.top)}` })}`);
  await ctx.close();
}
// reduced motion and no JS
for (const path of ['isep/', 'rd/']) {
  const n = path.slice(0, -1);
  { const { ctx, page } = await open(n + '-reduced', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, path); await page.waitForTimeout(1200); await go(page, 'main .rag-card'); await page.waitForTimeout(600); await el(page, 'main .rag-card', `${n}-rag-reduced`);
    log.push(`[${n}-reduced] canvases ${await page.evaluate(() => document.querySelectorAll('.ip-air').length)}, live ${await page.evaluate(() => document.querySelectorAll('.illu-live').length)}, rag "${await page.evaluate(() => document.querySelector('main .rag-card').className)}"`); await ctx.close(); }
  { const { ctx, page } = await open(n + '-nojs', { viewport: { width: 1440, height: 900 }, javaScriptEnabled: false }, path); await page.waitForTimeout(600); await go(page, 'main .rag-card').catch(() => {}); await el(page, 'main .rag-card', `${n}-rag-nojs`); await ctx.close(); }
}
// print: the RAG card must not appear on the printed sheet
for (const path of ['isep/', 'rd/']) {
  const { ctx, page } = await open(path + '-print', { viewport: { width: 1440, height: 900 } }, path);
  await page.emulateMedia({ media: 'print' }); await page.waitForTimeout(500);
  log.push(`[${path}print] visible rag cards ${await page.evaluate(() => [...document.querySelectorAll('.rag-card')].filter(e => e.offsetParent !== null).length)}`);
  await ctx.close();
}
writeFileSync('out/log.txt', log.join('\n') + '\n');
console.log(log.join('\n'));
await browser.close();
