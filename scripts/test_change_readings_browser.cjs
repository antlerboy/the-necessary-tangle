'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '../docs');
const OUTPUT = path.resolve(__dirname, '../validation/change-readings');
const ROUTE = '/reading/whose-change-whose-evidence/';
const report = { status: 'running', checks: [] };
let browser, server;

async function main() {
  fs.mkdirSync(OUTPUT, { recursive: true });
  let base = process.env.TANGLE_BASE_URL;
  if (!base) {
    server = http.createServer((req, res) => {
      let file = path.resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
      try {
        if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
        const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4' };
        res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      } catch { res.writeHead(404).end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
  }
  base = base.replace(/\/$/, '');
  report.base = base;
  browser = await chromium.launch({ headless: true });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + ROUTE, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('h1').textContent(), 'Whose change, whose evidence?');
    assert.equal(await page.locator('article.change-reading').count(), 6);
    assert.equal(await page.locator('.source-detail').count(), 12);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://transduction.systems' + ROUTE);
    assert.ok((await page.locator('#case').textContent()).includes('Fictional case:'));
    await page.getByRole('link', { name: 'Whose need is being counted?', exact: true }).first().click();
    assert.equal(new URL(page.url()).hash, '#needs');
    const disclosure = page.locator('#needs .source-detail').nth(1);
    await disclosure.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.ok(await disclosure.getAttribute('open') !== null, 'Keyboard must open source provenance');
    assert.ok((await disclosure.textContent()).includes('Not a complete primary-text review.'));
    assert.equal(await disclosure.getByRole('link', { name: 'Open the original source' }).getAttribute('href'), 'https://eprints.whiterose.ac.uk/id/eprint/118357/');
    await page.locator('#needs').getByRole('link', { name: 'Next question', exact: true }).click();
    assert.equal(new URL(page.url()).hash, '#public-value');
    await page.goBack(); assert.equal(new URL(page.url()).hash, '#needs');
    await page.locator('#needs').getByRole('link', { name: 'Choose another reading', exact: true }).click();
    assert.equal(new URL(page.url()).hash, '#choose');
    assert.equal(await page.locator('#choose tbody tr').count(), 6);
    if (width < 640) {
      const row = page.locator('#choose tbody tr').first();
      const boxes = await Promise.all([row.locator('th'), row.locator('td').nth(0), row.locator('td').nth(1)].map(cell => cell.boundingBox()));
      assert.ok(boxes.every(box => box.width > width - 100), 'Mobile comparison fields need readable width');
      assert.ok(boxes[0].y < boxes[1].y && boxes[1].y < boxes[2].y, 'Mobile comparison must read question, source, then limit');
    }
    await page.screenshot({ path: path.join(OUTPUT, 'guide-' + width + '.png'), fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Guide overflows at ' + width);
    await page.goto(base + '/library/art-of-change-making/', { waitUntil: 'networkidle' });
    assert.equal(await page.locator('ul.connections > li').count(), 73);
    assert.equal(await page.getByRole('link', { name: 'Read the account, practical question, and sources', exact: true }).count(), 6);
    assert.ok((await page.locator('main').textContent()).includes('remaining 67'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Register overflows at ' + width);
    await page.goto(base + '/library/?collection=Art%20of%20Change%20Making', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('#result-count')?.textContent.startsWith('73 of '));
    assert.equal(await page.locator('#library-collection').inputValue(), 'Art of Change Making');
    await page.locator('#library-query').fill('Taxonomy of Needs');
    await page.getByRole('heading', { name: 'Taxonomy of Needs', exact: true }).waitFor();
    assert.ok((await page.locator('#result-count').textContent()).startsWith('1 of '));
    for (const url of ['/?motion=off', '/journeys/', '/updates/', '/versions/']) {
      await page.goto(base + url, { waitUntil: 'networkidle' });
      assert.ok(await page.locator('a[href="' + ROUTE + '"]').count() > 0, 'Missing guide discovery at ' + url);
    }
    await page.goto(base + ROUTE, { waitUntil: 'networkidle' });
    assert.equal(await page.getByRole('link', { name: 'Open updates', exact: true }).getAttribute('href'), 'https://github.com/antlerboy/the-necessary-tangle/issues/2');
    assert.equal(await page.getByRole('link', { name: 'Suggest a correction with its source', exact: true }).getAttribute('href'), '/#view=contribute');
    const download = await context.request.get(base + ROUTE + 'portable-guide.html');
    assert.ok(download.ok(), 'Portable guide must be downloadable');
    const exported = await download.text();
    assert.ok(exported.includes('<meta name="tangle-export" content="offline">'));
    assert.ok(!/<script\b/i.test(exported), 'Published offline export must contain no scripts');
    assert.deepEqual(errors, []);
    report.checks.push({ width, readings: 6, source_disclosures: 12, destinations: 73, keyboard: 'source disclosure opened with Enter', history: 'back', source_limits: 'visible', discovery: 'home, journeys, source library', overflow: 'none', page_errors: errors });
    await context.close();
  }
  report.status = 'passed';
  console.log('Change readings passed at 390/1440: discovery, sources, comparison, keyboard, history, and no overflow.');
}
main().catch(error => { report.status = 'failed'; report.error = error.stack; console.error(error); process.exitCode = 1; }).finally(async () => {
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT, process.env.TANGLE_BASE_URL ? 'browser-live.json' : 'browser-local.json'), JSON.stringify(report, null, 2) + '\n');
  if (browser) await browser.close();
  if (server) { server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); }
});
