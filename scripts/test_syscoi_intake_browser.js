/* Public resource route, search, and narrow-screen containment. */
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../docs');
const output = path.resolve(__dirname, '../validation/syscoi-intake-browser');
let server, browser;
async function main() {
  let base = process.env.SYSCOI_BASE_URL;
  if (!base) {
    server = http.createServer((req, res) => {
      try {
        let file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://test').pathname));
        assert(file === root || file.startsWith(root + path.sep));
        if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
        res.setHeader('Content-Type', ({'.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'application/javascript', '.json':'application/json'})[path.extname(file)] || 'application/octet-stream');
        res.end(fs.readFileSync(file));
      } catch { res.writeHead(404); res.end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
  }
  fs.mkdirSync(output, {recursive:true});
  browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH} : {});
  const checks = [];
  for (const width of [1440, 390]) {
    const context = await browser.newContext({viewport:{width,height:900}});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(base + '/library/syscoi/');
    assert.equal(response.status(), 200);
    assert.equal(await page.locator('h1').textContent(), 'SysCoI reading');
    const data = await (await context.request.get(base + '/library/syscoi/intake.json')).json();
    assert.equal(await page.locator('.syscoi-resource').count(), data.resource_count);
    for (const post of data.posts) assert.equal(await page.locator('#post-' + post.post_id).count(), 1);
    const expected = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../sources/syscoi/intake.json'), 'utf8'));
    const packet = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../sources/syscoi/relationships.json'), 'utf8'));
    assert.deepEqual(data.observed_posts, expected.posts);
    assert.equal(data.manifest_sha256, crypto.createHash('sha256').update(JSON.stringify(expected)).digest('hex'));
    const graph = await (await context.request.get(base + '/assets/public-data.json')).json();
    const {observed_posts, ...projection} = data;
    assert.deepEqual(graph.syscoi_intake, projection);
    assert.equal(graph.meta.release, packet.release);
    const nodes = new Map(graph.nodes.map(n=>[n.id,n]));
    const edgeMap = new Map(graph.edges.map(e=>[e.id,e]));
    const evidence = new Map(graph.evidence.map(e=>[e.id,e]));
    const postMap = new Map(data.posts.map(p=>[p.post_id,p]));
    for(const decision of packet.posts){
      const post=postMap.get(decision.post_id);
      assert.equal(post.content_sha256,decision.content_sha256);
      if(!decision.atlas_id) continue;
      assert.equal(post.atlas_id,decision.atlas_id);
      assert(nodes.has(post.atlas_id));
      const entryLink = page.locator('#connections-' + post.post_id + ' a[href^="/neighbourhoods/?entry="]');
      assert.equal(await entryLink.count(),1);
      assert.equal(await entryLink.getAttribute('href'),'/neighbourhoods/?entry=' + post.atlas_id);
      assert.ok(await entryLink.isVisible());
      assert(post.edge_ids.length);
      // A reading can also evidence a claim between two other atlas entries.
      // Require a substantive incident edge AND exact source evidence for every displayed claim.
      assert(post.edge_ids.some(id => {
        const edge=edgeMap.get(id);
        return edge && [edge.source,edge.target].includes(post.atlas_id);
      }), 'No incident relationship for post '+post.post_id);
      for(const id of post.edge_ids) {
        const e=edgeMap.get(id);
        assert(e && nodes.has(e.source) && nodes.has(e.target), 'Missing endpoints: '+id);
        const claim=packet.edges.find(c=>c.id===id);
        const proofs=JSON.parse(e.evidence_ids).map(key=>evidence.get(key));
        assert(claim && claim.passages.some(p=>p.post_id===post.post_id &&
          proofs.some(v=>v && v.source_id==='src_syscoi_post_'+post.post_id &&
            v.content_hash===post.content_sha256 && v.url===p.url && v.locator===p.locator)),
          'Missing located evidence for '+post.post_id+' / '+id);
        assert.equal(await page.locator('#connections-'+post.post_id+' [data-edge="'+id+'"]').count(),1);
      }
    }
    for(const claim of packet.edges) {
      const e=edgeMap.get(claim.id);
      for(const key of ['source','target','relation_type','plain_phrase','scope_conditions','assertion_mode']) assert.equal(e[key],claim[key]);
      const proofs=JSON.parse(e.evidence_ids).map(id=>evidence.get(id));
      for(const p of claim.passages) {
        const current=postMap.get(p.post_id) || packet.legacy_review.find(x=>x.post_id===p.post_id);
        assert.notEqual(p.post_id != null,p.source_id != null);
        const sid=p.source_id || 'src_syscoi_post_'+p.post_id;
        const located=proofs.find(v=>v && v.source_id===sid && v.url===p.url && v.locator===p.locator);
        assert(located && located.public_evidence_status==='public',claim.id+' / '+sid);
        if(current) assert.equal(located.content_hash,current.content_sha256);
      }
    }
    assert(await page.getByRole('link', {name:'Open updates',exact:true}).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({path:path.join(output, 'collection-' + width + '.png')});
    await page.goto(base + '/library/?q=Ladder%20of%20Abstraction', {waitUntil:'networkidle'});
    assert.equal(await page.locator('.source-card').count(), 1);
    assert((await page.locator('.source-card').textContent()).includes('Bret Victor'));
    assert(await page.getByRole('link', {name:'New reading from SysCoI',exact:true}).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    checks.push({width, resource_count:data.resource_count, anchors:true, sourceSearch:true, containment:true, feedbackControl:true});
    await context.close();
  }
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({status:'passed', base, checks}, null, 2) + '\n');
  console.log('SysCoI resource browser checks passed:', JSON.stringify(checks));
}
main().catch(error => {console.error(error); process.exitCode = 1;}).finally(async () => {if(browser) await browser.close(); if(server) server.close();});
