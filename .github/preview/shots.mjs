// TEMPORARY review helper (feat/motion-ux): phone, dark-mode and jump screenshots. Removed before merging.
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
const t = async (n, f) => { try { await f() } catch (e) { log.push(`[${n}] failed: ${e.message.split('\n')[0]}`) } };
const P = (w, h, scheme = 'light') => ({ viewport: { width: w, height: h }, colorScheme: scheme, ...M });
// hidden-in-viewport count: reveal items still faded or drawings not finished
const blank = page => page.evaluate(() => { const H = innerHeight; let rv = 0, il = 0; document.querySelectorAll('.rv').forEach(e => { const r = e.getBoundingClientRect(); if (r.bottom > 0 && r.top < H && parseFloat(getComputedStyle(e).opacity) < .6) rv++ }); document.querySelectorAll('.illu-live').forEach(s => { const r = s.getBoundingClientRect(); if (r.bottom > 0 && r.top < H && !s.classList.contains('il-on')) il++ }); return `faded ${rv}, undrawn ${il}` });
async function menuJump(page, id) { await page.click('#menu-btn'); await page.waitForTimeout(700); await page.click(`#menu a[href="#${id}"]`); }

// 1. first screen on phones, light and dark, all three pages
for (const [nm, path] of [['home', ''], ['isep', 'isep/'], ['rd', 'rd/']]) for (const [w, h] of [[390, 844], [320, 640]]) for (const sc of ['light', 'dark']) await t(`${nm}-${w}-${sc}`, async () => {
  if (w === 320 && sc === 'light' && nm !== 'rd') return;
  const { ctx, page } = await open(`${nm}-${w}-${sc}`, P(w, h, sc), path);
  await page.waitForTimeout(6500); await shot(page, `${nm}-first-${w}-${sc}`);
  log.push(`[${nm}-${w}-${sc}] scrollW ${await page.evaluate(() => document.documentElement.scrollWidth)} themeBtn ${await page.evaluate(() => { const b = document.getElementById('theme-btn'); if (!b) return 'none'; const r = b.getBoundingClientRect(); return Math.round(r.left) + '-' + Math.round(r.right) })} caption ${await page.evaluate(() => (document.querySelector('.ip-note') || {}).textContent?.slice(0, 18))}`);
  await ctx.close();
});
// 2. research page: switch to dark with the new button, reload keeps it
await t('rd-btn', async () => {
  const { ctx, page } = await open('rd-btn', P(390, 844), 'rd/');
  await page.waitForTimeout(1500); await page.click('#theme-btn'); await page.waitForTimeout(800); await shot(page, 'rd-dark-by-button-390');
  await page.reload(); await page.waitForTimeout(1500);
  log.push(`[rd-btn] after reload data-theme=${await page.evaluate(() => document.documentElement.getAttribute('data-theme'))} pressed=${await page.evaluate(() => document.getElementById('theme-btn').getAttribute('aria-pressed'))}`);
  await page.evaluate(() => document.querySelector('#work').scrollIntoView()); await page.waitForTimeout(2500); await shot(page, 'rd-dark-work-390');
  await ctx.close();
});
// 3. jumps from the menu: nothing blank right after landing
for (const [nm, path, id] of [['home', '', 'cases'], ['home', '', 'skills'], ['isep', 'isep/', 'research'], ['isep', 'isep/', 'tsmc'], ['rd', 'rd/', 'work']]) await t(`jump-${nm}-${id}`, async () => {
  const { ctx, page } = await open(`jump-${nm}-${id}`, P(390, 844), path);
  await page.waitForTimeout(1500); await menuJump(page, id);
  await page.waitForTimeout(450); await shot(page, `jump-${nm}-${id}-450ms`);
  log.push(`[jump-${nm}-${id}] at 450ms ${await blank(page)}`);
  await page.waitForTimeout(800); log.push(`[jump-${nm}-${id}] at 1250ms ${await blank(page)}, jumping=${await page.evaluate(() => document.documentElement.classList.contains('jumping'))}`);
  // menu shows the current section
  await page.click('#menu-btn'); await page.waitForTimeout(800); await shot(page, `menu-current-${nm}-${id}`);
  log.push(`[menu-${nm}-${id}] current=${await page.evaluate(() => (document.querySelector('#menu a[aria-current]') || {}).getAttribute?.('href'))}`);
  await ctx.close();
});
// 4. ordinary scrolling still fades in (no regression)
await t('scroll', async () => {
  const { ctx, page } = await open('scroll', P(390, 844), '');
  await page.waitForTimeout(1200); await page.mouse.wheel(0, 1400); await page.waitForTimeout(150);
  log.push(`[scroll] just after wheel: ${await blank(page)}`); await page.waitForTimeout(1600); log.push(`[scroll] 1.7s later: ${await blank(page)}`);
  await ctx.close();
});
// 5. menu opening keeps the bar in place (desktop, classic scrollbar)
await t('bar', async () => {
  const { ctx, page } = await open('bar', { viewport: { width: 1280, height: 800 } }, '');
  await page.waitForTimeout(1500);
  const r = () => page.evaluate(() => { const b = document.querySelector('.bar').getBoundingClientRect(), w = document.querySelector('main') ? document.querySelector('main').getBoundingClientRect() : { left: 0 }; return `bar ${b.left.toFixed(1)}-${b.right.toFixed(1)} main ${w.left.toFixed(1)} sbw ${innerWidth - document.documentElement.clientWidth}` });
  const a = await r(); await page.click('#menu-btn'); await page.waitForTimeout(900); const b = await r();
  log.push(`[bar] closed ${a} | open ${b}`); await shot(page, 'menu-open-desktop');
  await ctx.close();
});
// 6. dark bar chart (home + ISEP)
for (const [nm, path] of [['home', ''], ['isep', 'isep/']]) await t(`bars-${nm}`, async () => {
  const { ctx, page } = await open(`bars-${nm}`, P(390, 844, 'dark'), path);
  await page.waitForTimeout(1200); await page.evaluate(() => document.querySelector('.ip-row').parentElement.scrollIntoView({ block: 'center' })); await page.waitForTimeout(3000);
  await el(page, '.ip-row >> xpath=..', `bars-dark-${nm}`); await ctx.close();
});
// 7. appendix icons jump to their figure, then the chart readout on a phone
await t('chips', async () => {
  const { ctx, page } = await open('chips', P(390, 844), '');
  await page.waitForTimeout(1200); await page.evaluate(() => document.querySelector('.methods-toggle').scrollIntoView({ block: 'center' })); await page.waitForTimeout(2500);
  await el(page, '.methods-toggle', 'chips-closed');
  const chips = page.locator('.methods-toggle .mt-ic'); await chips.nth(3).tap(); await page.waitForTimeout(1500);
  log.push(`[chips] open=${await page.evaluate(() => document.getElementById('cv').classList.contains('methods-open'))} DSC fig top=${await page.evaluate(() => Math.round(document.querySelectorAll('#methods figure.fig')[3].getBoundingClientRect().top))} ${await blank(page)}`);
  await shot(page, 'chip-dsc-landing');
  // now tap the EIS chart and scroll down a bit: the value should stay on screen
  await page.evaluate(() => document.querySelectorAll('#methods figure.fig')[0].scrollIntoView({ block: 'start' })); await page.waitForTimeout(1500);
  const box = await page.locator('#methods figure.fig').first().locator('.fig-chart svg').first().boundingBox();
  await page.touchscreen.tap(box.x + box.width * .55, box.y + box.height * .5); await page.waitForTimeout(400);
  log.push(`[readout] value="${await page.evaluate(() => document.querySelector('#methods .rd-val').textContent)}"`);
  await shot(page, 'readout-tapped');
  await page.evaluate(() => scrollBy(0, Math.round(innerHeight * .45))); await page.waitForTimeout(500);
  log.push(`[readout] after scroll top=${await page.evaluate(() => Math.round(document.querySelector('#methods .readout').getBoundingClientRect().top))}`);
  await shot(page, 'readout-after-scroll');
  // second tap on an icon while open: jumps, does not close
  await page.evaluate(() => document.querySelector('.methods-toggle').scrollIntoView({ block: 'center' })); await page.waitForTimeout(600);
  await chips.nth(4).tap(); await page.waitForTimeout(1500);
  log.push(`[chips2] open=${await page.evaluate(() => document.getElementById('cv').classList.contains('methods-open'))} TGA fig top=${await page.evaluate(() => Math.round(document.querySelectorAll('#methods figure.fig')[4].getBoundingClientRect().top))}`);
  await ctx.close();
});
// 8. desktop look unchanged + reduced motion + print layer
await t('desk', async () => { const { ctx, page } = await open('desk', { viewport: { width: 1440, height: 900 } }, 'rd/'); await page.waitForTimeout(6000); await shot(page, 'rd-desktop-light'); await ctx.close(); });
await t('reduced', async () => { const { ctx, page } = await open('reduced', { ...P(390, 844), reducedMotion: 'reduce' }, ''); await page.waitForTimeout(1200); await menuJump(page, 'cases'); await page.waitForTimeout(600); log.push(`[reduced] ${await blank(page)}`); await ctx.close(); });
// 9. landing moment: before (live site) vs after (this branch), shot when the scroll stops
const settle = async page => { const t0 = Date.now(); let y = -1, same = 0; while (Date.now() - t0 < 4000) { const ny = await page.evaluate(() => scrollY); if (ny === y) { if (++same >= 3) break } else same = 0; y = ny; await page.waitForTimeout(50) } return Date.now() - t0 };
for (const [tag, url] of [['before', 'https://b29374665-design.github.io/'], ['after', base]]) for (const id of ['cases', 'research']) await t(`land-${tag}-${id}`, async () => {
  const ctx = await browser.newContext(P(390, 844)); const page = await ctx.newPage(); await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(1500); await menuJump(page, id); const ms = await settle(page);
  await shot(page, `land-${tag}-${id}`); log.push(`[land-${tag}-${id}] stopped after ${ms}ms: ${await blank(page)}`); await ctx.close();
});
// 10. menu opening with a classic scrollbar (desktop browsers that show one)
{ const b2 = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  for (const [tag, url] of [['before', 'https://b29374665-design.github.io/'], ['after', base]]) { const ctx = await b2.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(1500);
    const r = () => page.evaluate(() => { const b = document.querySelector('.bar').getBoundingClientRect(); return `bar ${b.left.toFixed(1)}-${b.right.toFixed(1)} sbw ${innerWidth - document.documentElement.clientWidth}` });
    const a = await r(); await page.click('#menu-btn'); await page.waitForTimeout(900); log.push(`[bar2-${tag}] closed ${a} | open ${await r()}`); await ctx.close(); }
  await b2.close(); }
writeFileSync('out/log.txt',
 log.join('\n') + '\n');
console.log(log.join('\n'));
await browser.close();
