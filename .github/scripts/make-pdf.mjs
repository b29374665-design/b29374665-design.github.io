// Print rd/index.html (R&D version) to resume-rd-{zh,en}.pdf and index.html (main EHS version) to resume-{zh,en}.pdf with Chromium, using the page's own print stylesheet.
// Fails (and so leaves the old PDFs alone) if either sheet no longer fits on one A4 page.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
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
for (const lang of ['zh', 'en']) {
  const page = await browser.newPage();
  await page.goto(ehsUrl + (lang === 'en' ? '?lang=en' : ''), { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print' });
  chars += await page.evaluate(() => document.querySelector('.print-head').innerText + document.querySelector('.print-sheet').innerText);
  await page.close();
}
writeFileSync(join(fontDir, 'chars.txt'), chars);
console.log(execFileSync('python3', ['.github/scripts/print-fonts.py', join(fontDir, 'chars.txt'), fontDir]).toString().trim());
const printFontCss = [400, 700].map(w => `@font-face{font-family:"Print TC";font-weight:${w};src:url(data:font/ttf;base64,${readFileSync(join(fontDir, `print-tc-${w}.ttf`)).toString('base64')}) format("truetype")}`).join('')
  + '@media print{:root,:root[data-theme="dark"],:root:not([data-theme="light"]){--sans:"Print TC","Noto Sans TC",sans-serif}}';
for (const lang of ['zh', 'en']) {
  const page = await browser.newPage();
  await page.goto(ehsUrl + (lang === 'en' ? '?lang=en' : ''), { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: printFontCss });
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(async () => { await document.fonts.load('400 12px "Print TC"', '郭'); await document.fonts.load('700 12px "Print TC"', '郭'); await document.fonts.ready; });
  // room left on the page, per column (A4 minus 7 mm margins = 283 mm tall, 190 mm wide)
  await page.setViewportSize({ width: 718, height: 1070 });
  console.log(`ehs-${lang} room left (mm):`, JSON.stringify(await page.evaluate(() => {
    const mm = 96 / 25.4, top = document.querySelector('.print-head').getBoundingClientRect().top;
    const bottom = sel => Math.max(...[...document.querySelectorAll(sel + ' > *')].map(e => e.getBoundingClientRect().bottom));
    return { main: +(283 - (bottom('.print-sheet .ps-main') - top) / mm).toFixed(1), side: +(283 - (bottom('.print-sheet .ps-side') - top) / mm).toFixed(1) };
  })));
  if (process.env.PDF_DEBUG) console.log(`dbg-${lang}`, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.print-sheet .ps-main li, .print-sheet .ps-main p, .print-sheet .ps-main h3, .print-sheet .ps-main .when')].map(e => [e.tagName, (e.innerText||'').slice(0,40), Math.round(e.getBoundingClientRect().height*10)/10]))));
  const file = `resume-${lang}.pdf`;
  const pdf = await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  console.log(`${file}: ${pages} page(s), ${Math.round(pdf.length / 1024)} KB`);
  if (pages !== 1) throw new Error(`${file} has ${pages} pages; shorten the content or the print styles`);
  await page.close();
}
await browser.close();
