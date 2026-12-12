/* Verify the two repeatedly reported homepage regressions in the final build. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '../docs');
const output = path.resolve(__dirname, '../validation/home-carry-forward');
fs.mkdirSync(output, { recursive: true });
let server, browser;
const report = { status: 'running', checks: [] };

async function main() {
  let base = process.env.TANGLE_BASE_URL;
  if (!base) {
    server = http.createServer((req, res) => {
      let file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://test').pathname));
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
      try {
        if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
        const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };
        res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
        res.end(fs.readFileSync(file));
      } catch { res.writeHead(404, { 'Content-Type': 'text/html' }); res.end(fs.readFileSync(path.join(root, '404.html'))); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
  }
  browser = await chromium.launch({ headless: true });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/?mark=circular-impossibility', { waitUntil: 'load' });
    const mark = page.locator('[data-living-mark]');
    await page.waitForFunction(() => document.querySelector('[data-living-mark]')?.dataset.motionState === 'playing');
    assert.equal(await mark.locator('img[data-mark-format="animated-webp"]').count(), 1);
    const first = await mark.screenshot();
    let changed = false;
    for (let frame = 0; frame < 5 && !changed; frame++) {
      await page.waitForTimeout(250);
      changed = !first.equals(await mark.screenshot());
    }
    assert(changed, 'The rendered mark must visibly change frames, not merely carry an animated label');
    const original = await mark.getAttribute('data-mark-id');
    await mark.click();
    await page.waitForFunction(previous => {
      const mark = document.querySelector('[data-living-mark]');
      return mark.dataset.markId !== previous && mark.dataset.motionState === 'playing';
    }, original);
    assert.equal(await mark.locator('img[data-mark-format="animated-webp"]').count(), 1);
    await mark.focus();
    const beforeKey = await mark.getAttribute('data-mark-id');
    await page.keyboard.press('Enter');
    await page.waitForFunction(previous => document.querySelector('[data-living-mark]').dataset.markId !== previous, beforeKey);
    await mark.dblclick();
    await page.waitForFunction(() => document.fullscreenElement === document.querySelector('[data-living-mark]'));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.fullscreenElement);
    let previous = await mark.getAttribute('data-mark-id');
    for (let visit = 0; visit < 3; visit++) {
      await page.goto(base + '/', { waitUntil: 'load' });
      await page.waitForFunction(() => document.querySelector('[data-living-mark]')?.dataset.motionState === 'playing');
      const selected = await mark.getAttribute('data-mark-id');
      assert.notEqual(selected, previous, 'A reload must choose another animated mark');
      assert.equal(await mark.locator('img[data-mark-format="animated-webp"]').count(), 1);
      previous = selected;
    }
    const counts = page.locator('#homeMetrics');
    assert.equal(await page.locator('#homeMetrics').count(), 1);
    assert.equal(await counts.locator('.metric').count(), 4);
    assert(await counts.evaluate(element => element.parentElement.classList.contains('atlas-finder') && element.previousElementSibling?.textContent === 'Inside the atlas'));
    if (width > 800) {
      const finder = await page.locator('.atlas-finder').boundingBox();
      const example = await page.locator('.alarm-feature').boundingBox();
      assert(finder.x >= example.x + example.width, 'Counts belong in the right-hand column');
    }
    assert(await page.getByRole('link', { name: 'Open updates', exact: true }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
    await page.screenshot({ path: path.join(output, 'home-' + width + '.png') });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => document.querySelector('[data-living-mark]')?.dataset.motionState === 'paused');
    assert.equal(await mark.locator('img[data-mark-format="still"]').count(), 1);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => document.querySelector('[data-living-mark]')?.dataset.motionState === 'playing');
    assert.deepEqual(errors, []);
    report.checks.push({ width, actualAnimatedFrames: true, animatedReloads: 3, click: true, keyboard: true, fullScreenAndEscape: true, countsImmediatelyBelowHeading: true, reducedMotion: true, overflow: false });
    await context.close();
  }
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({viewport:{width,height:900}, hasTouch:width < 600, reducedMotion:'reduce'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(10000);
    const activate = link => width < 600 ? link.tap() : link.click();
    const checkWidth = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+2), 'Overflow at ' + width + ' on ' + page.url());
    await page.goto(base + '/?motion=off');
    await page.locator('#view-home.active #heroSearch').waitFor();
    const count = await page.locator('a:visible').count();
    console.log('Homepage links at ' + width + ': ' + count);
    assert(count <= 20, 'Check for new homepage lists or appended panels');
    assert.equal(await page.locator('#view-home a').count(), 6);
    await checkWidth();
    await activate(page.locator('.main-nav > [data-view=reading]'));
    for (const topic of ['ideas','change','people','collections','starts','community']) {
      await activate(page.locator('[data-topic="'+topic+'"]'));
      await page.locator('[data-shelf="'+topic+'"] a').first().waitFor();
      await checkWidth();
    }
    await activate(page.locator('.main-nav > [data-view=map]'));
    const first = page.locator('#directMap .destination').first();
    await first.waitFor();
    await checkWidth();
    await page.screenshot({path:path.join(output, 'connections-' + width + '.png')});
    assert.equal(await page.locator('#mapDepth').inputValue(),'1');
    // A native select can cut off its label without overflowing the page.
    const scaleFits = await page.locator('#mapDepth').evaluate(select => {
      const style = getComputedStyle(select);
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = [style.fontWeight, style.fontSize, style.fontFamily].join(' ');
      const space = select.clientWidth - parseFloat(style.paddingLeft) - Math.max(24, parseFloat(style.paddingRight));
      return ctx.measureText(select.selectedOptions[0].textContent).width <= space;
    });
    assert(scaleFits, 'Direct connections label is cut off at ' + width);
    assert((await page.locator('#directMap .destination').count()) <= 6);
    const expected = new URLSearchParams((await first.getAttribute('href')).slice(1)).get('focus');
    await activate(first);
    await page.waitForURL(url => new URLSearchParams(url.hash.slice(1)).get('focus') === expected);
    await page.waitForFunction(id => document.querySelector('#directMap h2 a')?.hash.includes('id='+id), expected);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('#directMap h2 a')?.hash.includes('person_w_ross_ashby'));
    const line = page.locator('#directMap .thread').first();
    const edge = new URLSearchParams((await line.getAttribute('href')).slice(1)).get('edge');
    await activate(line.locator('.line'));
    await page.locator('#returnToMap').waitFor();
    assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('edge'), edge);
    assert((await page.locator('#mapInspector').innerText()).includes('Claim-level locator'));
    await checkWidth();
    await page.reload();
    await page.locator('#returnToMap').click();
    await first.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(url => new URLSearchParams(url.hash.slice(1)).get('focus') === expected);
    await page.goto(base + '/?motion=off#view=map&focus=concept_feedback&depth=1&display=graph');
    await activate(page.getByRole('link', {name:'Next connections', exact:true}));
    await page.getByRole('link', {name:'Previous connections', exact:true}).waitFor();
    await checkWidth();
    assert.deepEqual(errors, []);
    report.checks.push({width, visibleLinks:count, directMap:true, scaleFits, readingTopics:6, evidenceReload:true, input:width < 600 ? 'touch' : 'mouse'});
    await context.close();
  }
  // A second-ring point used to take the click in the middle of this name.
  const rings = await browser.newContext({viewport:{width:1363,height:936},reducedMotion:'reduce'});
  const graph = await rings.newPage();
  await graph.goto(base + '/?motion=off#view=map&focus=concept_viability&layer=substantive&depth=all&display=graph');
  await graph.locator('#graphNodes .graph-node-group.selected[data-id="concept_viability"]').waitFor();
  await graph.locator('#mapDepth').selectOption('2');
  const name = graph.locator('#graphSvg [data-id="person_ivo_velitchkov"] tspan').first();
  await name.waitFor();
  await graph.locator('#graphSvg').scrollIntoViewIfNeeded();
  await graph.screenshot({path:path.join(output,'two-steps.png')});
  const clear = await name.evaluate(el => {
    const box = el.getBoundingClientRect();
    return [...document.querySelectorAll('#graphNodes .graph-node')].every(dot => {
      const b = dot.getBoundingClientRect();
      return b.right <= box.left || b.left >= box.right || b.bottom <= box.top || b.top >= box.bottom;
    });
  });
  assert(clear, 'Another node covers the Ivo Velitchkov label');
  await name.click({timeout:5000});
  await graph.waitForURL(url => new URLSearchParams(url.hash.slice(1)).get('focus') === 'person_ivo_velitchkov');
  assert.equal(await graph.locator('#mapSearch').inputValue(),'Ivo Velitchkov');
  report.checks.push({twoStepLabelClear:true, selectedByName:'Ivo Velitchkov'});
  await rings.close();
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const page = await plain.newPage();
  await page.goto(base + '/');
  assert.equal(await page.locator('.atlas-finder #homeMetrics .metric').count(), 4);
  await plain.close();
  const missing = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const missingPage = await missing.newPage();
  const missingErrors = [];
  missingPage.on('pageerror', error => missingErrors.push(error.message));
  await missingPage.goto(base + '/systemspractice');
  await missingPage.waitForURL(url => url.pathname === '/' && url.hash.includes('view=browse'));
  await missingPage.waitForFunction(() => document.querySelector('#browseSearch')?.value.toLowerCase() === 'systems practice');
  assert.equal(await missingPage.locator('#view-browse.active').count(), 1);
  assert.ok(await missingPage.locator('#browseCards a').count() > 0, 'The recovered address must produce actual search results');
  await missingPage.goto(base + '/missing/deep-service-route.html');
  await missingPage.waitForURL(url => url.pathname === '/' && url.hash.includes('q=missing'));
  await missingPage.waitForFunction(() => document.querySelector('#browseSearch')?.value === 'missing deep service route');
  assert.deepEqual(missingErrors, []);
  report.checks.push({ missingPathAutomaticSearch: true, compactNamedPathResolved: true, nestedPathAndExtension: true, noPageErrors: true });
  await missing.close();
  const coverage = await browser.newContext();
  const coveragePage = await coverage.newPage();
  for (const width of [1440, 390]) {
    await coveragePage.setViewportSize({ width, height: 900 });
    for (const route of ['/coverage/named/', '/coverage/unfix-32/']) {
      const response = await coveragePage.goto(base + route);
      assert.equal(response.status(), 200);
      assert.equal(await coveragePage.locator('link[rel="canonical"]').count(), 1);
      assert.equal(await coveragePage.locator('link[rel="canonical"]').getAttribute('href'), 'https://transduction.systems' + route);
      assert.equal(await coveragePage.locator('main h1').count(), 1);
    }
  }
  report.checks.push({ coverageCanonicalTargets: ['/coverage/named/', '/coverage/unfix-32/'], bothTargetsReadable: true, widths: [1440, 390] });
  await coverage.close();
  report.status = 'passed';
}
main().catch(error => { report.status = 'failed'; report.error = error.stack; process.exitCode = 1; }).finally(async () => {
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  console.log(JSON.stringify(report));
});
