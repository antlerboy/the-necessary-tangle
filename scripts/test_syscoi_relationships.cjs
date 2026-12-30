'use strict';
const assert = require('node:assert/strict');
const packet = require('../sources/syscoi/relationships.json');

module.exports = async function checkConnections(base, page, context, width, contained, edition) {
  async function json(path) {
    const response = await context.request.get(base + path);
    assert.ok(response.ok(), path);
    return response.json();
  }
  const intake = await json('/library/syscoi/intake.json');
  const audit = await json('/library/syscoi/audit.json');
  assert.equal(intake.graph_release, edition.graph_release);
  assert.deepEqual(audit, intake.audit);
  assert.equal(audit.connected + audit.pending.length, intake.posts.length);
  assert.deepEqual(Object.keys(audit.cohort).map(Number).sort(), [...packet.cohort].sort());
  assert.equal((await page.goto(base + packet.release_route)).status(), 200);
  await contained(page, 'SysCoI release at ' + width);
  assert.equal((await page.goto(base + '/library/syscoi/')).status(), 200);
  const routes = await page.locator('section[id^="connections-"]').evaluateAll(sections =>
    Object.fromEntries(sections.map(s => [s.id.slice('connections-'.length), {
      edges: [...s.querySelectorAll('[data-edge]')].map(e => e.dataset.edge),
      links: [...s.querySelectorAll('a')].map(a => a.getAttribute('href'))
    }])));
  assert.equal(Object.keys(routes).length, intake.post_count);
  for (const post of intake.posts) {
    const row = routes[post.post_id];
    assert.deepEqual(row.edges, post.edge_ids);
    if (post.atlas_id) {
      assert.ok(row.links.includes('/#view=item&id=' + post.atlas_id));
      assert.ok(row.links.includes('/#view=map&focus=' + post.atlas_id));
      assert.ok(row.edges.length);
    } else {
      assert.ok(post.pending && !packet.cohort.includes(post.post_id));
    }
  }
  await contained(page, 'SysCoI reading at ' + width);
  const reading = page.locator('#connections-29664');
  const href = await reading.locator('a[href^="/#view=item"]').first().getAttribute('href');
  const work = packet.nodes.find(n => n.id === 'publication_syscoi_post_29664');
  assert.equal(href, '/#view=item&id=' + work.id);
  await page.goto(base + href);
  await page.locator('#drawerBody .entry-head h1').waitFor();
  assert.equal(await page.locator('#drawerBody .entry-head h1').textContent(), work.label);
  const back = page.locator('#drawerBody a[href="/library/syscoi/#post-29664"]').first();
  await back.waitFor({state: 'attached'});
  const edgeLinks = page.locator('#drawerBody a.inspect-edge-link[data-edge]');
  await edgeLinks.first().waitFor({state: 'attached'});
  const actualIds = await edgeLinks.evaluateAll(links => links.map(link => link.dataset.edge));
  const expectedIds = packet.edges.filter(e => e.source === work.id || e.target === work.id).map(e => e.id);
  assert.ok(expectedIds.length >= 4);
  assert.ok(expectedIds.every(id => actualIds.includes(id)));
  await back.click();
  await page.waitForURL('**/library/syscoi/#post-29664');
  if (width === 1440) {
    const graph = await json('/assets/public-data.json');
    const {observed_posts, ...register} = intake;
    assert.equal(observed_posts.length, intake.post_count);
    assert.deepEqual(graph.syscoi_intake, register);
    const edges = new Map(graph.edges.map(e => [e.id, e]));
    const evidence = new Map(graph.evidence.map(e => [e.id, e]));
    const nodes = new Set(graph.nodes.filter(n => n.public_visibility === 'public').map(n => n.id));
    for (const d of packet.posts) {
      const post = intake.posts.find(p => p.post_id === d.post_id);
      assert.equal(post.content_sha256, d.content_sha256);
      assert.equal(post.atlas_id, d.atlas_id || null);
    }
    for (const expected of packet.edges) {
      const e = edges.get(expected.id);
      for (const field of ['source','target','plain_phrase','scope_conditions','relation_type','assertion_mode']) {
        assert.equal(e[field], expected[field], e.id + ' ' + field);
      }
      assert.ok(nodes.has(e.source) && nodes.has(e.target));
      const proof = JSON.parse(e.evidence_ids).map(id => evidence.get(id));
      for (const p of expected.passages) {
        assert.ok(proof.some(v => v.source_id === (p.source_id || 'src_syscoi_post_' + p.post_id) &&
          v.locator === p.locator && v.url === p.url), e.id);
      }
    }
    const observations = new Map(observed_posts.map(p => [p.post_id, p]));
    for (const post of intake.posts) {
      assert.equal(observations.get(post.post_id).content_sha256, post.content_sha256);
      if (!post.atlas_id) continue;
      await page.goto(base + '/#view=item&id=' + post.atlas_id);
      await page.locator('#drawerBody a[href="/library/syscoi/#post-' + post.post_id + '"]').first().waitFor({state:'attached'});
      for (const id of post.edge_ids) {
        const e = edges.get(id);
        assert.ok(JSON.parse(e.evidence_ids).some(v => evidence.get(v).source_id === 'src_syscoi_post_' + post.post_id && evidence.get(v).content_hash === post.content_sha256));
      }
    }
    console.log('Checked all SysCoI public links and evidence', audit.counts,
                audit.cohort_edge_count, intake.graph_edges_added, intake.atlas_nodes_added);
  }
};
