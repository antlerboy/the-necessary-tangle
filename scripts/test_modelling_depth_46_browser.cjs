'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '../docs');
const OUTPUT = path.resolve(__dirname, '../validation/modelling-depth-46/browser');
const packet = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../sources/modelling-depth-46/packet.json'), 'utf8'));
const ROUTE = packet.route;
let browser, server;
const report = { status: 'running', checks: [] };

async function serve() {
  const supplied = (process.env.TANGLE_BASE_URL || '').replace(/\/$/, '');
  if (supplied) return supplied;
  server = http.createServer((request, response) => {
    let file = path.resolve(ROOT, '.' + decodeURIComponent(new URL(request.url, 'http://local').pathname));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return response.writeHead(403).end();
    try {
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      const mime = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4' };
      response.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
      response.end(fs.readFileSync(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return 'http://127.0.0.1:' + server.address().port;
}

async function contained(page, label) {
  const sizes = await page.evaluate(() => ({ width: innerWidth, page: document.documentElement.scrollWidth }));
  assert.ok(sizes.page <= sizes.width + 1, label + ': horizontal overflow ' + JSON.stringify(sizes));
}

async function main() {
  fs.mkdirSync(OUTPUT, { recursive: true });
  const base = await serve();
  report.base = base;
  browser = await chromium.launch({ headless: true });
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    const edition = await (await context.request.get(base + '/reader-edition.json')).json();
    assert.match(edition.graph_release, /^0\.\d+$/);
    assert.ok(Number(edition.graph_release.split('.')[1]) >= 46);
    assert.equal(edition.reader_release, edition.graph_release);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + ROUTE, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('h1').textContent(), packet.title);
    assert.equal(await page.locator('.model-choice tbody tr').count(), 4);
    assert.equal(await page.locator('.profile-links li').count(), 16);
    assert.equal(await page.locator('.journey-cards article').count(), 3);
    assert.equal(await page.locator('.source-detail').count(), 11);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://transduction.systems' + ROUTE);
    assert.ok((await page.locator('#case').textContent()).includes('Fictional teaching case.'));
    await page.waitForFunction(() => document.getElementById('loop-experiment').classList.contains('ready'));
    assert.match(await page.locator('#loop-result').textContent(), /shrink every two steps.*0\.25/);
    await page.locator('#link-a').focus();
    await page.keyboard.press('Home');
    assert.equal(await page.locator('#link-a').inputValue(), '0');
    await page.keyboard.press('End');
    assert.equal(await page.locator('#link-a').inputValue(), '1.8');
    assert.match(await page.locator('#loop-result').textContent(), /shrink every two steps.*0\.9/);
    await page.getByRole('button', { name: 'Both 1.2', exact: true }).click();
    assert.match(await page.locator('#loop-result').textContent(), /grow every two steps.*1\.44/);
    await page.getByRole('button', { name: 'Both 1', exact: true }).click();
    assert.match(await page.locator('#loop-result').textContent(), /repeat every two steps/);
    const values = page.locator('.value-detail');
    await values.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.notEqual(await values.getAttribute('open'), null);
    assert.equal(await page.locator('#loop-values tr').count(), 13);
    assert.deepEqual(await page.locator('#loop-values tr').last().locator('td').allTextContents(), ['8', '3']);
    await page.locator('#link-a').focus(); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight');
    await page.locator('#link-b').focus(); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight');
    assert.match(await page.locator('#loop-values tr').last().textContent(), /e-12/);
    await page.getByRole('button', { name: 'Both 0.5', exact: true }).click();
    const source = page.locator('.source-detail').first();
    await source.locator('summary').focus(); await page.keyboard.press('Enter');
    assert.notEqual(await source.getAttribute('open'), null, 'Keyboard source disclosure');
    assert.ok((await source.textContent()).includes('Read:'));
    assert.equal(await page.getByRole('link', { name: 'Open updates', exact: true }).getAttribute('href'), 'https://github.com/antlerboy/the-necessary-tangle/issues/2');
    if (width < 760) {
      const boxes = await page.locator('.model-choice tbody tr').first().locator('th,td').evaluateAll(cells => cells.map(c => c.getBoundingClientRect().width));
      assert.ok(boxes.every(n => n > width - 120), 'Readable mobile comparison fields');
    }
    await contained(page, 'Reader at ' + width);
    if (width !== 320) await page.screenshot({ path: path.join(OUTPUT, 'reader-' + width + '.png'), fullPage: true });
    const paths = [...packet.cohort.map(id => '/entries/' + id + '/'), ...packet.journeys.map(j => '/journeys/' + j.id + '/'), packet.release_route];
    for (const route of paths) {
      const response = await page.goto(base + route, { waitUntil: 'load' });
      assert.equal(response.status(), 200, route);
      assert.equal(await page.locator('h1').count(), 1, route);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://transduction.systems' + route);
      assert.equal(await page.getByRole('link', { name: 'Open updates', exact: true }).count(), 1);
      await contained(page, route + ' at ' + width);
      if (route.startsWith('/entries/')) {
        assert.match(await page.locator('main').textContent(), /curatorial|curator|editorial review/i);
        const request = await context.request.get(base + route + 'record.json');
        assert.ok(request.ok());
        const record = await request.json();
        assert.equal(record.release, edition.graph_release);
        assert.equal(record.profile.review_status, 'research_pass_needs_editor');
        assert.ok(record.evidence_locators.length > 0);
        assert.ok(record.evidence_locators.every(e => !('excerpt_or_summary' in e)));
      }
    }
    const journeyRoute = '/journeys/' + packet.journeys[0].id + '/';
    await page.goto(base + journeyRoute);
    const entry = page.getByRole('link', { name: 'Read Modelling', exact: true });
    const [popup] = await Promise.all([context.waitForEvent('page'), entry.click({ modifiers: ['Control'] })]);
    await popup.waitForURL('**/entries/concept_modelling/');
    await popup.waitForLoadState();
    assert.equal(new URL(popup.url()).pathname, '/entries/concept_modelling/');
    await popup.close();
    await entry.click();
    await page.waitForURL('**/entries/concept_modelling/');
    await page.goBack();
    assert.equal(new URL(page.url()).pathname, journeyRoute);
    if (Number(edition.graph_release.split('.')[1]) >= 47) {
      await require('./test_syscoi_relationships.cjs')(base, page, context, width, contained, edition);
    }
    assert.deepEqual(errors, []);
    report.checks.push({ width, profiles: 16, journeys: 3, release_account: 1, comparison_rows: 4, source_disclosures: 11, keyboard: 'sliders and disclosures', model_cases: 'contracting, repeating, expanding, small nonzero values', navigation: 'modified-click new tab and browser Back', overflow: 'none', page_errors: errors });
    await context.close();
  }
  report.status = 'passed';
}

main().catch(error => { report.status = 'failed'; report.error = error.stack; console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
});
