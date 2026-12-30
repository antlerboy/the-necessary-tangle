'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '../docs');
const OUTPUT = path.resolve(__dirname, '../validation/neighbourhoods/browser');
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
  fs.mkdirSync(OUTPUT, {recursive:true});
  const base = await serve(), pageUrl = base + '/neighbourhoods/';
  report.base = base;
  browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
  for (const width of [1280,390,320]) {
    const context = await browser.newContext({viewport:{width,height:930},hasTouch:width<600,reducedMotion:'reduce'});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const use = target => width < 600 ? target.tap() : target.click();
    const visit = async (query = '') => {
      await page.goto(pageUrl + (query ? '?' + query : ''),{waitUntil:'domcontentloaded'});
      await page.locator('#reading[aria-busy=false]').waitFor();
      assert.equal(await page.locator('[role=alert]').count(),0);
      await contained(page,query);
    };
    const edition = await (await context.request.get(base+'/reader-edition.json')).json();
    await visit();
    assert.equal(await page.locator('body').getAttribute('data-release'),edition.graph_release);
    assert.equal(await page.locator('.questions a').count(),6);
    assert.equal(await page.locator('a[aria-label="Open updates"]').getAttribute('href'),
      'https://github.com/antlerboy/the-necessary-tangle/issues/2');
    assert.equal(await page.locator('#reading h1').innerText(),'Neighbourhoods');
    await page.locator('#find').fill('SSM');
    await page.keyboard.press('ArrowDown');
    assert.ok((await page.locator(':focus').getAttribute('href')).includes('method_or_methodology_soft_systems_methodology_ssm'));
    await page.keyboard.press('Enter');
    await page.locator('#groups').waitFor();
    const ssm = new URL(page.url()).searchParams.get('entry');
    assert.equal(ssm,'method_or_methodology_soft_systems_methodology_ssm');
    if (width < 600) await use(page.locator('#groups summary'));
    await use(page.locator('[data-lens=challenge]'));
    const objection = page.locator('[data-claim=e58_jackson_objection]');
    await objection.waitFor();
    assert.match(await objection.innerText(),/Reported position/i);
    await use(objection.locator('.proof summary'));
    assert.ok((await objection.locator('.sources a').first().getAttribute('href')).startsWith('https://'));
    await contained(page,'open source');
    await use(page.locator('.switch a[href*="view=groups"]'));
    const group = page.locator('.triad').filter({has:page.locator('[data-claim=e58_mingers_jackson]')}).first();
    await group.waitFor();
    assert.equal(await group.locator('.sketch svg a').count(),3);
    const arrow = group.locator('.sketch svg a').first();
    if (width < 600) await arrow.locator('.hit').tap();
    else { await arrow.focus(); await page.keyboard.press('Enter'); }
    await group.locator('[data-side][aria-current=location] details.proof[open]').waitFor();
    assert.match(new URL(page.url()).hash,/^#claim-arrow-/);
    const anchor = await arrow.getAttribute('href');
    assert.ok(anchor.includes(await group.getAttribute('data-left')));
    assert.ok(anchor.includes(await group.getAttribute('data-right')));
    assert.equal(new URL(page.url()).hash,anchor);
    assert.equal(await group.locator('[data-side][aria-current]').getAttribute('id'),anchor.slice(1));
    await contained(page,'open triangle');
    await page.reload({waitUntil:'domcontentloaded'});
    await group.locator('[data-side][aria-current=location] details.proof[open]').waitFor();
    await group.evaluate(el => el.scrollIntoView());
    await page.screenshot({path:path.join(OUTPUT,'dispute-'+width+'.png')});
    // Simulate a reader opening an old page number after the two neighbours have moved.
    await visit('entry=concept_emergence&view=groups&page=2');
    const moved = await page.locator('.triad .sketch svg a').first().getAttribute('href');
    await visit('entry=concept_emergence&view=groups&page=1' + moved);
    await page.locator('[data-side][aria-current=location] details.proof[open]').waitFor();
    assert.equal(await page.locator('[data-side][aria-current]').getAttribute('id'),moved.slice(1));
    await visit('entry=concept_emergence&lens=needs&direction=out');
    for (const part of ['weak','intrinsic']) {
      const claim = page.locator('[data-claim=e58_'+part+'_emergence]');
      assert.ok(await claim.count());
      assert.match(await claim.innerText(),/explanatory prerequisite/i);
    }
    await use(page.locator('.directions a[href*="direction=in"]'));
    assert.equal(await page.locator('[data-claim=e58_weak_emergence]').count(),0);
    await page.goBack();
    await page.locator('[data-claim=e58_weak_emergence]').waitFor();
    await visit('entry=concept_autopoiesis&kind=works');
    await use(page.locator('#narrow summary'));
    await page.locator('select[name=basis]').selectOption('located');
    await page.locator('input[name=q]').fill('triggering');
    await contained(page,'open filters');
    await use(page.locator('form.filter button'));
    await page.locator('[data-claim=e58_social_challenge]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('q'),'triggering');
    await use(page.locator('[data-claim=e58_social_challenge] summary'));
    await contained(page,'passage');
    await visit('entry=publication_leonard_glossary');
    await page.locator('#second').fill('The VSM Guide');
    await page.keyboard.press('Enter');
    const shared = page.locator('[data-neighbour=concept_variety_attenuation]');
    await shared.waitFor();
    assert.equal(await shared.locator('.sides > div').count(),2);
    assert.equal(await shared.locator('[data-claim=e58_guide_signal],[data-claim=e58_glossary_signal]').count(),2);
    await use(shared.locator('summary').first());
    await contained(page,'comparison');
    await shared.evaluate(el => el.scrollIntoView());
    await page.screenshot({path:path.join(OUTPUT,'comparison-'+width+'.png')});
    await visit('entry=concept_feedback');
    assert.equal(await page.locator('article.neighbour').count(),6);
    assert.equal(await page.locator('#overlaps > ol > li[data-suggestion]').count(),4);
    await use(page.locator('.pager [rel=next]').first());
    assert.equal(new URL(page.url()).searchParams.get('page'),'2');
    assert.equal(await page.locator('article.neighbour').count(),6);
    await use(page.locator('.pager [rel=prev]').first());
    await use(page.locator('#overlaps .pager a').last());
    assert.equal(new URL(page.url()).searchParams.get('set'),'2');
    await visit('entry=corpus_antlerboy_public_library');
    assert.ok(await page.locator('article.neighbour').count()<=6);
    await visit('entry=unrecognised');
    assert.match(await page.locator('#reading').innerText(),/Try finding it above/);
    await visit('entry=publication_syscoi_post_29902');
    if (width === 1280) {
      const [opened] = await Promise.all([context.waitForEvent('page'),page.locator('article.neighbour h3 a').first().click({modifiers:['Control']})]);
      await opened.locator('#reading[aria-busy=false] h1').waitFor();
      assert.notEqual(new URL(opened.url()).searchParams.get('entry'),'publication_syscoi_post_29902');
      await opened.close();
      await page.bringToFront();
      await visit('entry=concept_autopoiesis&kind=works&q=triggering');
      const proof = page.locator('[data-claim=e58_social_challenge]');
      await use(proof.locator('summary'));
      await use(proof.locator('a.map-link'));
      await page.locator('#returnToMap').waitFor();
      assert.ok((await page.locator('#mapInspector').innerText()).includes('Claim-level locator'));
      await page.locator('#returnToMap').click();
      await page.locator('#directMap a[href="/neighbourhoods/?entry=concept_autopoiesis"]').waitFor();
      await page.goto(base + '/?motion=off#view=item&id=concept_emergence');
      await page.locator('.entry-actions a[href="/neighbourhoods/?entry=concept_emergence"]').waitFor();
      await page.goto(base + '/entries/concept_emergence/');
      await page.locator('a[href="/neighbourhoods/?entry=concept_emergence"]').first().waitFor();
      await page.goto(base + '/library/syscoi/#post-29902');
      await page.locator('#connections-29902 a[href="/neighbourhoods/?entry=publication_syscoi_post_29902"]').waitFor();
    }
    await require('./test_reading_paths_browser.cjs')({page,context,width,base,visit,use,contained,OUTPUT});
    assert.deepEqual(errors,[]);
    report.checks.push({width,edition:edition.graph_release,search:true,groups:true,direction:true,sources:true,
      comparison:true,history:true,paging:true,containment:true,paths:true,neighbourGroups:true,
      weights:true,directory:true,counting:true,regulation:true,errors});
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
