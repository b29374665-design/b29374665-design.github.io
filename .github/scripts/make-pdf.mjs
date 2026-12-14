// Print rd/index.html (R&D version) to resume-rd-{zh,en}.pdf and index.html (main EHS version) to resume-{zh,en}.pdf with Chromium, using the page's own print stylesheet.
// Fails (and so leaves the old PDFs alone) if either sheet no longer fits on one A4 page.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const url = pathToFileURL('rd/index.html').href;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
// R&D version (rd/index.html, always role=rd) in two languages
for (const [role, lang] of [['rd', 'zh'], ['rd', 'en']]) {
  const page = await browser.newPage();
  const q = [role === 'rd' ? 'role=rd' : '', lang === 'en' ? 'lang=en' : ''].filter(Boolean).join('&');
  await page.goto(url + (q ? '?' + q : ''), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  const file = `resume-${role === 'rd' ? 'rd-' : ''}${lang}.pdf`;
  const pdf = await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  console.log(`${file}: ${pages} page(s), ${Math.round(pdf.length / 1024)} KB`);
  if (pages !== 1) throw new Error(`${file} has ${pages} pages; shorten the content or the print styles`);
  await page.close();
}
// Main EHS page (index.html) has its own one-page print résumé.
// Chromium embeds the web font (variable) and the system Noto CJK (CFF) as Type 3 fonts, which made the
// Chinese PDF ~2.4 MB; print-fonts.py builds small static TrueType subsets of exactly the characters on the
// two print sheets, injected for the PDF only (the live site is unchanged).
const ehsUrl = pathToFileURL('index.html').href;
const fontDir = mkdtempSync(join(tmpdir(), 'ehs-fonts-'));
let chars = '';
const isepUrl = pathToFileURL('isep/index.html').href; // TEMP preview
for (const [u, lang] of [[ehsUrl, 'zh'], [ehsUrl, 'en'], [isepUrl, 'zh'], [isepUrl, 'en']]) {
  const page = await browser.newPage();
  await page.goto(u + (lang === 'en' ? '?lang=en' : ''), { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print' });
  chars += await page.evaluate(() => document.querySelector('.print-head').innerText + document.querySelector('.print-sheet').innerText);
  await page.close();
}
writeFileSync(join(fontDir, 'chars.txt'), chars);
console.log(execFileSync('python3', ['.github/scripts/print-fonts.py', join(fontDir, 'chars.txt'), fontDir]).toString().trim());
const printFontCss = [400, 700].map(w => `@font-face{font-family:"Print TC";font-weight:${w};src:url(data:font/ttf;base64,${readFileSync(join(fontDir, `print-tc-${w}.ttf`)).toString('base64')}) format("truetype")}`).join('')
  + '@media print{:root,:root[data-theme="dark"],:root:not([data-theme="light"]){--sans:"Print TC","Noto Sans TC",sans-serif}}';
const room = []; // TEMP preview
for (const [u, pre, lang] of [[ehsUrl, '', 'zh'], [ehsUrl, '', 'en'], [isepUrl, 'isep-', 'zh'], [isepUrl, 'isep-', 'en']]) {
  const page = await browser.newPage();
  await page.goto(u + (lang === 'en' ? '?lang=en' : ''), { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: printFontCss });
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(async () => { await document.fonts.load('400 12px "Print TC"', '郭'); await document.fonts.load('700 12px "Print TC"', '郭'); await document.fonts.ready; });
  // room left on the page, per column (A4 minus 7 mm margins = 283 mm tall, 190 mm wide)
  await page.setViewportSize({ width: 718, height: 1070 });
  const r = JSON.stringify(await page.evaluate(() => {
    const mm = 96 / 25.4, top = document.querySelector('.print-head').getBoundingClientRect().top;
    const bottom = sel => Math.max(...[...document.querySelectorAll(sel + ' > *')].map(e => e.getBoundingClientRect().bottom));
    return { main: +(283 - (bottom('.print-sheet .ps-main') - top) / mm).toFixed(1), side: +(283 - (bottom('.print-sheet .ps-side') - top) / mm).toFixed(1) };
  }));
  console.log(`${pre}${lang} room left (mm):`, r); room.push(`${pre}${lang} ${r}`);
  const file = `resume-${pre}${lang}.pdf`;
  const pdf = await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  console.log(`${file}: ${pages} page(s), ${Math.round(pdf.length / 1024)} KB`);
  if (pages !== 1) console.log(`WARN ${file} has ${pages} pages`); // TEMP preview
  await page.close();
}
// TEMP preview: screenshots of the changed ISEP sections, room report, stage ISEP PDFs
mkdirSync('_preview', { recursive: true });
writeFileSync('_preview/room.txt', room.join('\n') + '\n');
const audit = [];
for (const [name, u] of [['isep', isepUrl], ['ehs', ehsUrl]]) for (const lang of ['zh', 'en']) {
  const page = await browser.newPage({ viewport: { width: 1536, height: 560 }, reducedMotion: 'reduce' });
  await page.goto(u + (lang === 'en' ? '?lang=en' : ''), { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const p = `_preview/ui-${name}-${lang}`;
  await page.screenshot({ path: `${p}-top.png` });
  try { await page.click('#menu-btn'); await page.waitForTimeout(700); await page.screenshot({ path: `${p}-menu.png` }); await page.click('#menu-btn'); await page.waitForTimeout(400); } catch (e) { audit.push(`${name}-${lang} menu error ${e.message.split('\n')[0]}`); }
  for (const id of ['tsmc', 'fit', 'work']) { try { await page.locator('#' + id).screenshot({ path: `${p}-${id}.png`, animations: 'disabled' }); } catch (e) {} }
  try { await page.locator('#methods .methods-toggle').click({ timeout: 3000 }); await page.waitForTimeout(900); } catch (e) { audit.push(`${name}-${lang} toggle error`); }
  const over = await page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map(e => e.tagName + '.' + (e.className.baseVal ?? e.className) + ' ' + e.scrollWidth + '>' + e.clientWidth).slice(0, 25));
  audit.push(`${name}-${lang} overflow: ${JSON.stringify(over)}`);
  try { await page.locator('#methods').screenshot({ path: `${p}-methods.png`, animations: 'disabled' }); } catch (e) {}
  await page.close();
}
writeFileSync('_preview/audit.txt', audit.join('\n') + '\n'); console.log(audit.join('\n'));
execFileSync('git', ['add', 'resume-isep-zh.pdf', 'resume-isep-en.pdf', '_preview']);
await browser.close();
