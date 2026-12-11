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
// R&D desktop hero timeline
{
  const { ctx, page } = await open('rd-d', { viewport: { width: 1440, height: 900 } }, 'rd/');
  await page.waitForTimeout(2500); await shot(page, 'rd-hero-2500ms'); await page.waitForTimeout(7000); await shot(page, 'rd-hero-9500ms');
  log.push(`[rd-d] canvases ${await page.evaluate(() => document.querySelectorAll('.ip-air').length)}, ping ${await page.evaluate(() => document.querySelectorAll('.ip-ping').length)}`);
  await ctx.close();
}
for (const [nm, path, vp, scheme] of [['rd-d', 'rd/', { width: 1440, height: 900 }, 'light'], ['rd-dk', 'rd/', { width: 1440, height: 900 }, 'dark'], ['rd-m', 'rd/', { width: 390, height: 800, ...M }, 'light'], ['rd-en', 'rd/?lang=en', { width: 1440, height: 900 }, 'light']]) {
  const { ctx, page } = await open(nm, { viewport: vp, colorScheme: scheme }, path);
  await page.waitForTimeout(7000);
  if (nm !== 'rd-d') await shot(page, `${nm}-hero`);
  await go(page, '#research .paper'); await page.waitForTimeout(3900); await el(page, '#research .paper', `${nm}-paper`);
  await go(page, '#work .illu-band'); await page.waitForTimeout(4700); await el(page, '#work .illu-band', `${nm}-sofa`);
  await go(page, '#methods .intro-row'); await page.waitForTimeout(4000); await el(page, '#methods .intro-row', `${nm}-methods`);
  await go(page, '#contact', 'end'); await page.waitForTimeout(1800); await shot(page, `${nm}-footer`);
  log.push(`[${nm}] live ${await page.evaluate(() => [...document.querySelectorAll('.illu-live')].map(s => s.className.baseVal).join(' | '))}; leftover rv ${await page.evaluate(() => document.querySelectorAll('.rv:not(.rv-in)').length)}`);
  await ctx.close();
}
// first screen on a phone
for (const [w, h] of [[390, 844], [320, 640]]) {
  const { ctx, page } = await open(`rd-fs${w}`, { viewport: { width: w, height: h }, ...M }, 'rd/');
  await page.waitForTimeout(7000); await shot(page, `rd-first-${w}x${h}`);
  log.push(`[rd-fs${w}x${h}] ${await page.evaluate(() => { const c = document.querySelector('.ip-curve').getBoundingClientRect(), b = document.querySelector('.bar').getBoundingClientRect(); return `curve ${Math.round(c.top)}-${Math.round(c.bottom)} bar top ${Math.round(b.top)} scrollW ${document.documentElement.scrollWidth}` })}`);
  await ctx.close();
}
// ISEP text changes
for (const [nm, path] of [['isep-d', 'isep/'], ['isep-en', 'isep/?lang=en']]) {
  const { ctx, page } = await open(nm, { viewport: { width: 1440, height: 900 } }, path);
  await page.waitForTimeout(1000);
  await go(page, '#about .lead'); await page.waitForTimeout(1500); await el(page, '#about .lead', `${nm}-lead`);
  await go(page, '#research .paper'); await page.waitForTimeout(3900); await el(page, '#research .paper', `${nm}-paper`);
  await ctx.close();
}
// reduced motion and no JS on the R&D page
{ const { ctx, page } = await open('rd-reduced', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, 'rd/'); await page.waitForTimeout(1500); await shot(page, 'rd-hero-reduced');
  log.push(`[rd-reduced] canvases ${await page.evaluate(() => document.querySelectorAll('.ip-air').length)}, live ${await page.evaluate(() => document.querySelectorAll('.illu-live').length)}, rv ${await page.evaluate(() => document.querySelectorAll('.rv').length)}`); await ctx.close(); }
{ const { ctx, page } = await open('rd-nojs', { viewport: { width: 1440, height: 900 }, javaScriptEnabled: false }, 'rd/'); await page.waitForTimeout(800); await shot(page, 'rd-hero-nojs'); await go(page, '#contact', 'end').catch(() => {}); await shot(page, 'rd-footer-nojs'); await ctx.close(); }
// print: nothing from the motion layer on the printed sheet
{ const { ctx, page } = await open('rd-print', { viewport: { width: 1440, height: 900 } }, 'rd/');
  await page.waitForTimeout(1500); await page.emulateMedia({ media: 'print' }); await page.waitForTimeout(500);
  log.push(`[rd-print] visible hero ${await page.evaluate(() => [...document.querySelectorAll('.ip-hero,.ip-air,.illu-live,.illu-m,.mail-card')].filter(e => e.offsetParent !== null || e.getClientRects().length).length)}`);
  await ctx.close(); }
writeFileSync('out/log.txt', log.join('\n') + '\n');
console.log(log.join('\n'));
await browser.close();
