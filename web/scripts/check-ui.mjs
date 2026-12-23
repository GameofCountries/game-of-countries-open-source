// Exercise the built site entirely in Chromium with no network or private services.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './chromium.mjs';

const PAGES = ['/exports', '/electricity', '/compare'];
const world = JSON.parse(readFileSync(new URL('../dist/data/world.json', import.meta.url), 'utf8'));

async function checkSwitches(page, phone, paths) {
  const activate = (button) => phone ? button.tap() : button.press('Enter');
  const select = async (index, clue) => {
    if (phone) await activate(page.locator('.menu-burger'));
    await activate(page.locator('.gg-free .gm-row').nth(index));
    await page.locator('.mode-free ' + clue).first().waitFor();
    const help = page.locator('.qrow > .howto-btn:first-child');
    await activate(help);
    await page.getByRole('dialog', { name: 'How to play' }).waitFor();
    await page.keyboard.press('Escape');
    await help.and(page.locator(':focus')).waitFor();
  };
  await page.locator('.treemap .tile').first().waitFor();
  await page.evaluate(() => {
    window.flashes = 0;
    function observe() {
      if (document.querySelector('.game-loading, .treemap:empty')) window.flashes++;
      requestAnimationFrame(observe);
    }
    observe();
  });
  await select(1, '.waffle');
  await select(0, '.treemap .tile');
  await select(2, '.compare-option');
  await activate(page.locator('.brand-home'));
  await page.locator('.mode-free .treemap .tile').first().waitFor();
  assert.equal(await page.evaluate(() => window.flashes), 0);
  assert.equal(paths.filter((p) => p === '/').length, 1);
  const preload = await page.locator('link[as=fetch]').evaluate((link) => new URL(link.href).pathname);
  assert.match(preload, /^\/data\/cache\/[a-f0-9]{20}\/game\.json$/);
  assert.deepEqual(paths.filter((p) => p.endsWith('/game.json')), [preload]);
  assert.equal(paths.filter((p) => p.endsWith('/world.json')).length, 1);
  assert.equal(paths.some((p) => p.endsWith('/profile.json')), false);
}

// Each address opens its challenge in Free play. Back and Forward follow, even past an old Daily preference.
async function checkAddresses(page) {
  const clues = ['.treemap', '.waffle', '.compare-option'];
  const shown = async (index, address = PAGES[index]) => {
    await page.locator('.mode-free ' + clues[index]).first().waitFor();
    const url = new URL(page.url());
    assert.equal(url.pathname + url.search, address);
  };
  const titles = [];
  for (const [i, address] of PAGES.entries()) {
    await page.goto('https://local.test' + address);
    await shown(i);
    titles.push(await page.title());
  }
  assert.equal(new Set(titles).size, 3);
  await page.locator('.brand-home').click();
  await shown(0, '/');
  assert.equal(await page.title(), 'Game of Countries');
  await page.goBack();
  await shown(2);
  assert.equal(await page.title(), titles[2]);
  await page.goForward();
  await shown(0, '/');
  // The hosted game's Free play links work here too.
  await page.goto('https://local.test/electricity?play=free');
  await shown(1, '/electricity?play=free');
  await page.goto('https://local.test/');
  await shown(0, '/');
}

async function checkGuessShortcut(page) {
  const shortcut = page.locator('button.guess-dock');
  await shortcut.tap();
  await shortcut.waitFor({ state: 'hidden' });
  const changes = await page.getByRole('combobox').evaluate(async (input) => {
    const edge = input.getBoundingClientRect().bottom + scrollY - innerHeight;
    const events = [];
    let shown = false;
    const observer = new MutationObserver(() => {
      const current = !!document.querySelector('button.guess-dock');
      if (current !== shown) events.push(current);
      shown = current;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    // Pause just inside the edge, then cross slowly in both directions.
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    scrollTo(0, edge + 12);
    await pause(1100);
    const stationary = events.splice(0);
    for (const direction of [-1, 1]) {
      for (let step = 0; step < 60; step++) {
        scrollBy(0, direction);
        await new Promise(requestAnimationFrame);
      }
      await pause(350);
    }
    observer.disconnect();
    return { stationary, scrolling: events };
  });
  assert.deepEqual(changes, { stationary: [], scrolling: [true, false] });
  await page.evaluate(() => scrollTo(0, 0));
  await shortcut.waitFor();
}

async function checkDesktopMenu(page) {
  const viewport = page.viewportSize();
  const chart = page.locator('.treemap');
  await page.setViewportSize({ width: 1099, height: 720 });
  await page.locator('.top.compact').waitFor();
  const before = await chart.boundingBox();
  await page.setViewportSize({ width: 1100, height: 720 });
  const rail = page.getByRole('navigation', { name: 'Games' });
  await rail.waitFor();
  const after = await chart.boundingBox();
  assert.ok(after.width >= before.width, 'Showing the rail must not shrink the clue');
  assert.equal(await rail.locator('.gm-row').count(), 3);
  const menu = page.getByRole('button', { name: /^Games menu/ });
  const drawer = page.getByRole('dialog', { name: 'Games' });
  await menu.press('Enter');
  await drawer.waitFor();
  assert.equal(await drawer.locator('.gm-row').count(), 3);
  assert.deepEqual(await chart.boundingBox(), after);
  await page.keyboard.press('Escape');
  await menu.and(page.locator(':focus')).waitFor();
  await rail.locator('.icon-power').click();
  await page.locator('.waffle').waitFor();
  assert.equal(await drawer.count(), 0);
  await menu.click();
  await drawer.locator('.icon-exports').click();
  await chart.waitFor();
  await drawer.waitFor({ state: 'hidden' });
  await page.setViewportSize(viewport);
}

async function checkCompare(page, width, paths) {
  if (width < 500) await page.locator('.mode-word').tap();
  const menu = page.locator('.gg-free .gm-row').filter({ hasText: 'Compare' });
  if (width < 500) await menu.tap();
  else await menu.press('Enter');
  const options = page.locator('button.compare-option');
  await options.first().waitFor();
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('cg1:compare:free')));
  const initial = await progress();
  paths.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.mode-free #compare-question').waitFor();
  assert.deepEqual(await progress(), initial);
  assert.equal(paths.some((p) => /\/(world|profile)\.json$/.test(p)), false);
  if (width < 500) await options.first().tap();
  else await options.first().press('Enter');
  await page.locator('#answer-heading:focus').waitFor();
  assert.equal(await options.count(), 0);
  assert.equal((await progress()).played, 1);
  assert.equal((await progress()).pick, 0);
  await page.locator('.compare-reveal').getByRole('button', { name: 'Source', exact: true }).click();
  await page.locator('.compare-reveal .note-body p').first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.compare-tally').waitFor();
  await page.locator('.round-dock').getByRole('button', { name: 'Statistics' }).click();
  assert.equal(await page.locator('.compare-stats .st-v').first().textContent(), '1');
  assert.equal(await page.locator('.seg-daily, .fb-top, .gg-daily').count(), 0);
  await page.locator('.move-tap').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save to file' }).click();
  const file = await (await download).path();
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(backup.data['compare:free'], await progress());
  await page.locator('.stats-next').click();
  await page.locator('#compare-question:focus').waitFor();
  assert.notEqual((await progress()).id, initial.id);
  if (width < 500) await options.last().tap();
  else await options.last().press('Enter');
  await page.locator('.round-dock').getByRole('button', { name: 'Statistics' }).click();
  await page.locator('.move-tap').click();
  await page.locator('input[type=file]').setInputFiles({ name: 'game.json', mimeType: 'application/json', buffer: readFileSync(file) });
  await page.getByRole('button', { name: 'Replace my statistics' }).click();
  await page.getByRole('button', { name: 'Undo import' }).waitFor();
  assert.deepEqual(await progress(), backup.data['compare:free']);
  await page.keyboard.press('Escape');
  await page.locator('.mode-free .compare-tally').waitFor();
  console.log(width, 'Compare, credits, reload, Statistics, next question and restore passed');
}

const browser = await launchChromium();
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: width < 500, reducedMotion: 'reduce' });
    page.setDefaultTimeout(6000);
    const errors = [];
    const paths = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      paths.push(url.pathname);
      if (url.host !== 'local.test' || url.pathname.startsWith('/api/') || route.request().method() !== 'GET') {
        errors.push(url.pathname);
        return route.abort();
      }
      const path = url.pathname === '/' ? '/index.html' : PAGES.includes(url.pathname) ? url.pathname + '.html' : url.pathname;
      return route.fulfill({ path: fileURLToPath(new URL('../dist' + path, import.meta.url)) });
    });
    await page.addInitScript(() => localStorage.setItem('cg1:pref:mode', '"daily"'));
    await page.goto('https://local.test/');
    await page.locator('.mode-free #guess-input').waitFor();
    await checkSwitches(page, width < 500, paths);
    await checkAddresses(page);
    if (width < 500) await checkGuessShortcut(page);
    else await checkDesktopMenu(page);
    await page.getByRole('button', { name: 'Open Statistics' }).click();
    assert.equal(await page.locator('.seg-daily, .fb-top, .move-invite').count(), 0);
    await page.keyboard.press('Escape');
    for (const [i, game] of ['exports', 'power'].entries()) {
      if (width < 500) await page.locator(i === 0 ? '.menu-burger' : '.mode-word').tap();
      assert.equal(await page.locator('.gg-daily').count(), 0);
      await page.locator('.gg-free .gm-row').nth(i).click();
      await page.waitForFunction((g) => !!localStorage.getItem('cg1:free:' + g), game);
      const answer = await page.evaluate((g) => JSON.parse(localStorage.getItem('cg1:free:' + g)).answer, game);
      const tip = page.getByRole('button', { name: 'Population & GDP' });
      await tip.click();
      // One credit for every answer, naming the exception, so it never points at the country being guessed.
      await page.locator('.tip-panel').getByRole('button', { name: 'Source', exact: true }).click();
      assert.match(await page.locator('.tip-panel .note-body').innerText(), /World Bank\.\s+For Taiwan we use its statistics agency \(DGBAS\)/);
      await tip.click();
      const guess = page.getByRole('combobox');
      const map = page.locator('.map-box > svg');
      await map.waitFor();
      assert.equal(await page.getByText('Pick on map', { exact: true }).count(), 0);
      // Target the country itself so Playwright waits for a stable layout before tapping.
      const brazil = map.locator(`path[d="${world.c.BRA.d}"]`);
      if (width < 500) await brazil.tap();
      else await brazil.click();
      await page.waitForFunction(() => document.querySelector('#guess-input').value === 'Brazil');
      await guess.fill('zzzz');
      await page.getByText('No country matches. Check the spelling.').waitFor();
      assert.equal(await page.getByRole('listbox').count(), 0);
      await guess.fill(answer === 'FRA' ? 'Canada' : 'France');
      await page.getByRole('option').first().click();
      const profile = i === 0 && page.waitForResponse('**/data/cache/*/profile.json');
      await page.locator('button[type=submit]').click();
      await page.waitForFunction((g) => JSON.parse(localStorage.getItem('cg1:free:' + g)).guesses.length === 1, game);
      if (profile) assert.ok((await profile).ok());
      await page.reload({ waitUntil: 'networkidle' });
      await page.locator('.mode-free #guess-input').waitFor();
      assert.equal(await page.evaluate((g) => JSON.parse(localStorage.getItem('cg1:free:' + g)).guesses.length, game), 1);
      await page.getByRole('button', { name: 'Give up and show the answer' }).click();
      await page.getByText('Giving up counts as a loss in your statistics.').waitFor();
      await page.getByRole('button', { name: 'Keep playing' }).click();
      await page.getByRole('button', { name: 'Give up and show the answer' }).click();
      await page.getByRole('button', { name: 'Yes, show it' }).click();
      await page.locator('#answer-heading').waitFor();
      await page.locator('#profile .pager').waitFor();
      await page.locator('#profile [role=status]').waitFor({ state: 'hidden' });
      const next = page.getByRole('group', { name: 'Next', exact: true });
      await next.getByRole('button', { name: 'Statistics' }).click();
      await page.getByRole('dialog').waitFor();
      assert.deepEqual(await page.locator('.st-tile .st-k').allTextContents(), ['Played', 'Solve rate', 'Countries solved']);
      await page.locator('.mine.unsolved .result-tag svg').waitFor();
      await page.keyboard.press('Escape');
      await next.getByRole('button', { name: /Next country/ }).click();
      await guess.waitFor();
      console.log(width, game, 'map, typing, reload, Statistics and next round passed');
    }
    await checkCompare(page, width, paths);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
