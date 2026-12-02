'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '../docs');
const OUT = path.resolve(__dirname, '../validation/change-readings-stage2');
const ROUTE = '/reading/who-can-change-what/';
const report = { status: 'running', checks: [] };
let browser, server;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let base = process.env.TANGLE_BASE_URL;
  if (!base) {
    server = http.createServer((req, res) => {
      let file = path.resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
      try {
        if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
        const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      } catch { res.writeHead(404).end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
  }
  base = base.replace(/\/$/, ''); report.base = base;
  browser = await chromium.launch({ headless: true });
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + ROUTE, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('h1').textContent(), 'Who can change what?');
    assert.equal(await page.locator('article.reading-note').count(), 12);
    assert.equal(await page.locator('.source-detail').count(), 29);
    assert.equal(await page.locator('.comparison tbody tr').count(), 12);
    const credit = await page.locator('#source-lc_co-production-the-egg-model').textContent();
    assert.ok(credit.includes('Authors/byline: no individual page byline established.'));
    assert.ok(credit.includes('The page attributes the discussed theory to:'));
    await page.getByRole('link', { name: 'Who gets to alter the decision?', exact: true }).first().click();
    assert.equal(new URL(page.url()).hash, '#journey-participation');
    assert.equal(await page.locator('#journey-participation .route-steps > li').count(), 4);
    await page.locator('#journey-participation .route-steps a').first().click();
    assert.equal(new URL(page.url()).hash, '#stakeholder-analysis');
    const source = page.locator('#stakeholder-analysis .source-detail').first();
    await source.locator('summary').focus(); await page.keyboard.press('Enter');
    assert.notEqual(await source.getAttribute('open'), null);
    assert.equal(await source.locator('a[data-original-source]').getAttribute('href'), 'https://www.leadershipcentre.org.uk/artofchangemaking/theory/stakeholder-analysis/');
    assert.ok((await page.locator('#stakeholder-analysis').textContent()).includes('trust'));
    await page.goBack(); assert.equal(new URL(page.url()).hash, '#journey-participation');
    if (width < 640) {
      const cells = page.locator('.comparison').first().locator('tbody tr').first();
      const boxes = await Promise.all([cells.locator('th'), cells.locator('td').nth(0), cells.locator('td').nth(1)].map(cell => cell.boundingBox()));
      assert.ok(boxes.every(box => box.width > 200), 'Comparison fields need readable width');
      assert.ok(boxes[0].y < boxes[1].y && boxes[1].y < boxes[2].y, 'Mobile comparison must stack reading, question, and limit');
    }
    for (const id of ['participation', 'learning', 'collective-action']) {
      await page.goto(base + ROUTE + id + '/', { waitUntil: 'networkidle' });
      assert.equal(await page.locator('.route-steps > li').count(), 4);
      assert.ok((await page.locator('main').textContent()).includes('Fictional case:'));
      if (id === 'participation') {
        const body = await page.locator('main').textContent();
        assert.ok(body.includes("Attendance isn't consent") && body.includes('Allow listening and declining'));
        if (width === 390) await page.screenshot({ path: path.join(OUT, 'participation-390-viewport.png') });
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    await page.goto(base + '/library/art-of-change-making/', { waitUntil: 'networkidle' });
    assert.equal(await page.locator('ul.connections > li').count(), 73);
    assert.equal(await page.getByRole('link', { name: 'Read the account, application, and source limits', exact: true }).count(), 18);
    assert.ok((await page.locator('main').textContent()).includes('remaining 55'));
    await page.goto(base + '/library/?collection=Art%20of%20Change%20Making', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('#result-count')?.textContent.startsWith('73 of '));
    await page.locator('#library-query').fill('World');
    await page.waitForFunction(() => document.querySelector('#result-count')?.textContent.startsWith('1 of '));
    for (const route of ['/?motion=off', '/journeys/', '/updates/', '/versions/']) {
      await page.goto(base + route, { waitUntil: 'networkidle' });
      assert.ok(await page.locator('a[href="' + ROUTE + '"]').count() > 0, 'Missing discovery route: ' + route);
    }
    await page.goto(base + ROUTE, { waitUntil: 'networkidle' });
    assert.equal(await page.getByRole('link', { name: 'Contribute a correction with a source', exact: true }).getAttribute('href'), '/#view=contribute');
    assert.equal(await page.getByRole('link', { name: 'Open updates', exact: true }).getAttribute('href'), 'https://github.com/antlerboy/the-necessary-tangle/issues/2');
    const download = await context.request.get(base + ROUTE + 'portable-guide.html');
    assert.ok(download.ok()); const html = await download.text();
    assert.ok(html.includes('<meta name="tangle-export" content="offline">') && !/<script\b/i.test(html));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: path.join(OUT, 'guide-' + width + '-viewport.png') });
    if (width === 390) await page.locator('.comparison').first().screenshot({ path: path.join(OUT, 'comparison-390.png') });
    await page.screenshot({ path: path.join(OUT, 'guide-' + width + '.png'), fullPage: true });
    assert.deepEqual(errors, []);
    report.checks.push({ width, readings: 12, source_disclosures: 29, route_pages: 3, original_source: 'keyboard and href', comparison: '12 rows, mobile stacked', current_register: '18 developed/55 queued/73 total', catalogue: '73 stable source identities', contribution: 'native correction link, no submission sent', overflow: false });
    await context.close();
  }
  if (!process.env.TANGLE_BASE_URL) {
    const offline = await browser.newContext({ viewport: { width: 390, height: 900 } });
    await offline.setOffline(true);
    const page = await offline.newPage(); const external = [];
    page.on('request', request => { if (/^https?:/.test(request.url())) external.push(request.url()); });
    await page.goto(pathToFileURL(path.join(ROOT, ROUTE, 'portable-guide.html')).href);
    assert.equal(await page.locator('article.reading-note').count(), 12);
    const detail = page.locator('.source-detail').first(); await detail.locator('summary').focus(); await page.keyboard.press('Enter');
    assert.notEqual(await detail.getAttribute('open'), null);
    assert.deepEqual(external, []); report.offline = 'opened without network, source disclosure works, no automatic HTTP requests';
    await page.screenshot({ path: path.join(OUT, 'offline-390.png'), fullPage: true });
    await offline.close();
  }
  report.status = 'passed'; console.log(JSON.stringify(report));
}
main().catch(error => { report.status = 'failed'; report.error = error.stack; console.error(error); process.exitCode = 1; }).finally(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, process.env.TANGLE_BASE_URL ? 'browser-live.json' : 'browser-local.json'), JSON.stringify(report, null, 2) + '\n');
  if (browser) await browser.close();
  if (server) { server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); }
});
