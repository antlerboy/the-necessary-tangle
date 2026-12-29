'use strict';
// Check every public entry, independently of this release's selection of examples.
const assert = require('node:assert/strict');
const api = require('../docs/neighbourhoods/model.js');
const raw = require('../docs/neighbourhoods/network.json');
const graph = require('../docs/assets/public-data.json');
const original = require('../docs/assets/dependency-model.js').create(graph);
const net = api.create(raw);
const same = (a,b) => assert.deepEqual([...a].sort(),[...b].sort());
const current = original.edges.filter(e => !['rejected','superseded','legacy_unresolved'].includes(e.claim_status));
assert.equal(raw.release, graph.meta.release);
assert.equal(net.nodes.size, graph.meta.public_entry_count);
same(net.nodes.keys(),original.nodes.keys());
same(net.active.map(e => e.id),current.map(e => e.id));
assert.equal(new Set(net.active.map(e => e.id)).size,net.active.length);
assert.ok(raw.evidence.every(r => !('excerpt_or_summary' in r)));
const originals = new Map(current.map(e => [e.id,e]));
const expected = new Map([...original.nodes.keys()].map(k => [k,[]]));
for (const edge of net.active) {
  const before = originals.get(edge.id);
  for (const key of ['relation_type','relation_family','source','target','claim_status','assertion_mode',
    'plain_phrase','scope_conditions','directed','source_locator']) {
    assert.equal(edge[key] || '',before[key] || '',edge.id + ' ' + key);
  }
  same(edge.evidence_ids,original.unpack(before.evidence_ids));
  same(edge.source_ids,original.unpack(before.source_ids));
  for (const key of [edge.source,edge.target]) expected.get(key).push(edge.id);
  if (['catalogues_resource','source_text_mentions','listed_in_bibliography','presents','part_of','related_to',
    'associated_with','legacy_association_unspecified','conceptually_related_to','pedagogic_prerequisite'].includes(edge.relation_type)) {
    assert.notEqual(net.lens(edge),'needs');
    if (edge.relation_type !== 'pedagogic_prerequisite') assert.equal(net.pattern(edge),false);
  }
  for (const p of net.proofs(edge)) {
    assert.equal(original.evidence.get(p.id).public_evidence_status,'public');
    assert.equal(p.locator || '',original.evidence.get(p.id).locator || '');
  }
}
for (const s of raw.sources) if (s.url) {
  assert.equal(original.sources.get(s.id).public_link_status,'public_link');
  assert.equal(s.url, original.sources.get(s.id).url);
}
let empty = 0, pairs = 0, trios = 0, largest = 0, triadEntries = 0, suggestions = 0;
const keys = rows => rows.map(r => r.id);
const ids = rows => rows.flatMap(r => r.edges.map(e => e.id));
for (const id of net.nodes.keys()) {
  const rows = net.list(id);
  if (!rows.length) empty++;
  largest = Math.max(largest,rows.length);
  same(ids(rows),expected.get(id));
  assert.equal(rows.length,new Set(keys(rows)).size);
  const strict = original.direct(id);
  same(keys(net.list(id,{lens:'needs',direction:'in'})),strict.predecessors);
  same(keys(net.list(id,{lens:'needs',direction:'out'})),strict.dependents);
  same(Object.keys(api.lenses).filter(l => l!=='all').flatMap(lens => ids(net.list(id,{lens}))),expected.get(id));
  same(['in','out','both'].flatMap(direction => ids(net.list(id,{direction}))),expected.get(id));
  const groups = net.triangles(id);
  if (groups.length) triadEntries++;
  trios += groups.length;
  const neighbours = net.neighbours.get(id);
  const allPairs = new Set();
  for (const a of neighbours.keys()) for (const b of neighbours.keys()) {
    if (a < b && net.neighbours.get(a).has(b)) allPairs.add([a,b].join('|'));
  }
  same(groups.map(row => [row.a,row.b].sort().join('|')),allPairs);
  for (const row of groups) {
    for (const [a,b,edges] of [[id,row.a,row.first],[id,row.b,row.second],[row.a,row.b,row.middle]]) {
      assert.ok(edges.length && edges.every(e => net.pattern(e) && [e.source,e.target].includes(a) && [e.source,e.target].includes(b)));
    }
  }
  const overlaps = net.overlaps(id);
  if (overlaps.length) suggestions++;
  pairs += overlaps.length;
  let previous = Infinity;
  for (const row of overlaps) {
    assert.ok(row.weight > 0 && row.weight <= previous);
    previous = row.weight;
    assert.notEqual(id,row.id);
    const right = net.neighbours.get(row.id);
    const common = [...neighbours.keys()].filter(k => right.has(k));
    assert.ok(common.length >= 2);
    same(row.common,common);
    const comparison = net.compare(id,row.id);
    same(keys(comparison.shared),common);
    for (const peer of comparison.shared) {
      same(peer.left.map(e => e.id),neighbours.get(peer.id).map(e => e.id));
      same(peer.right.map(e => e.id),right.get(peer.id).map(e => e.id));
    }
    const weight = common.reduce((total,k) => total + 1/Math.log2(1+net.neighbours.get(k).size),0) /
      Math.sqrt(neighbours.size * right.size);
    assert.ok(Math.abs(weight-row.weight) < 1e-10);
  }
}
assert.equal(trios % 3,0);
assert.equal(pairs % 2,0);
for (const [alias,id] of Object.entries(raw.canonical_redirects)) same(ids(net.list(alias)),ids(net.list(id)));
const ssm = 'method_or_methodology_soft_systems_methodology_ssm', cyb = 'organisation_cybernetics_society';
assert.equal(net.search('SSM')[0],ssm);
assert.equal(net.search('CybSoc')[0],cyb);
assert.equal(net.search('VSM')[0],'method_or_methodology_viable_system_model_vsm');
assert.ok(ids(net.list(ssm,{lens:'challenge',basis:'reported'})).includes('e58_jackson_objection'));
assert.ok(ids(net.list(ssm,{lens:'challenge',kind:'people',direction:'in'})).includes('e58_mingers_limits'));
assert.ok(ids(net.list('person_john_mingers',{basis:'interpretation'})).includes('e58_mingers_observer'));
assert.ok(net.triangles(ssm,{lens:'challenge'}).some(g => g.middle.some(e => e.id==='e58_mingers_jackson')));
assert.ok(ids(net.list('concept_autopoiesis',{kind:'works',q:'triggering'})).includes('e58_social_challenge'));
assert.ok(ids(net.list('concept_emergence',{lens:'needs',direction:'out',basis:'interpretation'})).includes('e58_weak_emergence'));
assert.ok(ids(net.list('publication_syscoi_post_29902',{basis:'located'})).includes('e_syscoi_29902_leverage_58'));
assert.ok(keys(net.compare('publication_leonard_glossary','publication_walker_vsm_guide').shared).includes('concept_variety_attenuation'));
assert.ok(net.list('corpus_foundational_papers_2024',{type:'presents'}).length > 80);
assert.ok(net.list('corpus_antlerboy_public_library',{lens:'records'}).length > 250);
assert.equal(net.list('not_an_id').length,0);
assert.equal(net.overlaps('not_an_id').length,0);
assert.equal(net.compare(ssm,ssm).shared.length,0);
assert.ok(largest > 100);
console.log(JSON.stringify({release:raw.release, entries:net.nodes.size, active:net.active.length, empty, largest,
  connected_trios:trios/3, triadEntries, possible_comparisons:pairs/2, suggestions}));
