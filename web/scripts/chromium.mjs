import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

// Prefer Playwright's browser when installed. Some development images ship system Chromium.
export function launchChromium() {
  const local = '/usr/bin/chromium';
  const fallback = !existsSync(chromium.executablePath()) && existsSync(local) ? local : undefined;
  return chromium.launch({ executablePath: process.env.CHROMIUM_PATH || fallback });
}
