// Renders the flag-icons 4x3 SVGs (MIT) for countries and trade partners into one PNG sprite, so the app
// ships a single image instead of ~200 files. Run when flag-icons or either list changes:
//   node scripts/build-flag-sprite.mjs        (needs Playwright with Chromium)
// Writes src/assets/flags.png and src/assets/flags.json ({iso2: index}).
import fs from 'node:fs';
import path from 'node:path';
import { launchChromium } from './chromium.mjs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '..');
const countries = JSON.parse(fs.readFileSync(path.resolve(web, '..', 'data', 'out', '2024', 'countries.json'), 'utf8').replace(/:\s*NaN\b/g, ': null'));
const SRC = path.join(web, 'node_modules', 'flag-icons', 'flags', '4x3');
export const COLS = 16;
const W = 60;
const H = 45;

const codes = [...new Set(countries.map((c) => c.iso2).filter(Boolean).map((s) => s.toLowerCase()))]
  .filter((c) => fs.existsSync(path.join(SRC, `${c}.svg`)))
  .sort();
if (codes.length !== countries.length) {
  throw new Error('Each country needs a unique ISO code and a matching flag-icons SVG.');
}
// Append partners outside the guess list so existing country indices stay stable.
const partners = JSON.parse(fs.readFileSync(path.join(web, 'src', 'assets', 'partnerFlags.json'), 'utf8'));
codes.push(...Object.values(partners).filter((code) => !codes.includes(code)));
const rows = Math.ceil(codes.length / COLS);
const cells = codes
  .map((c, i) => {
    const uri = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(SRC, `${c}.svg`)).toString('base64');
    return `<img src="${uri}" style="position:absolute;left:${(i % COLS) * W}px;top:${Math.floor(i / COLS) * H}px;width:${W}px;height:${H}px">`;
  })
  .join('');
const html = `<!DOCTYPE html><html><body style="margin:0"><div id="s" style="position:relative;width:${COLS * W}px;height:${rows * H}px">${cells}</div></body></html>`;

const b = await launchChromium();
const p = await b.newPage({ viewport: { width: COLS * W, height: rows * H }, deviceScaleFactor: 1 });
await p.setContent(html);
await p.waitForFunction(() => [...document.images].every((i) => i.complete));
if (!(await p.evaluate(() => [...document.images].every((img) => img.naturalWidth > 0)))) {
  await b.close();
  throw new Error('A flag failed to render.');
}
await p.locator('#s').screenshot({ path: path.join(web, 'src', 'assets', 'flags.png'), omitBackground: true });
await b.close();
fs.writeFileSync(path.join(web, 'src', 'assets', 'flags.json'), JSON.stringify({ cols: COLS, rows, w: W, h: H, i: Object.fromEntries(codes.map((c, i) => [c, i])) }));
console.log(`flags.png: ${codes.length} flags, ${COLS}x${rows}`);
