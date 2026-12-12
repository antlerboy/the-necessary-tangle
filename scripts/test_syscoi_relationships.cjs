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
        assert.ok(proof.some(v => v.source_id === 'src_syscoi_post_' + p.post_id &&
          v.locator === p.locator && v.url === p.url), e.id);
      }
    }
    console.log('Checked all SysCoI public links and evidence', audit.counts,
                audit.cohort_edge_count, intake.graph_edges_added, intake.atlas_nodes_added);
  }
};
