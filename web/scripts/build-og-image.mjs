// Renders scripts/og-image.html into public/og-image.png (1200×630), the link-preview image.
// Needs Playwright with Chromium: `node scripts/build-og-image.mjs` from web/.
import { launchChromium } from './chromium.mjs';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
// Serve only the template and its bundled fonts, even where file URLs are disabled.
await page.route('**/*', (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname === '/scripts/og-image.html' || /^\/src\/identity\/fonts\/[a-z-]+\.woff2$/.test(pathname)) {
    return route.fulfill({ path: here('..' + pathname) });
  }
  return route.abort();
});
await page.goto('https://local.test/scripts/og-image.html');
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: here('../public/og-image.png') });
await browser.close();
console.log('wrote public/og-image.png');
