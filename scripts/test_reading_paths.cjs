'use strict';
// Compare the reader with separate enumerations on the public projection.
// The original test checks every direct claim and all three sides of each triangle.
const assert = require('node:assert/strict');
const api = require('../docs/neighbourhoods/model.js');
const raw = require('../docs/neighbourhoods/network.json');
const graph = require('../docs/assets/public-data.json');
const net = api.create(raw), {nodes, routes, active} = net;
const ids = list => list.map(e=>e.id);
const same = (a,b,k) => assert.deepEqual([...a].sort(),[...b].sort(),k);
const edges = new Map(active.map(e=>[e.id,e]));
const marker = graph.neighbourhoods_59;
const sourceOnly = e => ['asserted','source_explicit','source_exposition'].includes(e.assertion_mode);
const directed = e => ['true',true,'yes'].includes(e.directed);
const proof = new Map(raw.evidence.map(r=>[r.id,r]));
const starts = ['concept_ackoff_mess','publication_tees_valuation','concept_warrant','organisation_sesc',
  'concept_requisite_variety','publication_syscoi_post_29833','concept_algedonic_chile'];
for (const k of starts) assert.ok(nodes.has(k),k);
for (const k of marker.added_ids.edges) {
  const e = edges.get(k);
  assert.ok(e && e.evidence_ids.length && e.evidence_ids.every(id=>proof.get(id)?.locator && proof.get(id).url),k);
  for (const [a,b] of [[e.source,e.target],[e.target,e.source]]) {
    const reverse = a !== e.source;
    assert.ok(net.list(a).find(r=>r.id===b).edges.some(c=>c.id===k),k);
    const step = opt => net.steps(a,b,opt).some(c=>c.id===k);
    assert.equal(step(),net.eligible(e),k);
    assert.equal(step({basis:'source'}),net.eligible(e) && sourceOnly(e),k);
    assert.equal(step({flow:'forward'}),net.eligible(e) && !reverse && directed(e),k);
    assert.equal(step({flow:'needs'}),!reverse && net.types.get(e.relation_type).strict_dependency==='yes',k);
  }
}
for (const n of raw.nodes) {
  if (n.member) assert.ok(active.some(e=>e.source===n.id && e.target==='organisation_ifsr' && e.relation_type==='member_of'),n.id);
}
for (const e of active) {
  if (['catalogues_resource','listed_in_bibliography','offers_reading_route_to','member_of','cites','taught_in',
       'authored_by','received_award','coauthored_with','presents','source_text_mentions'].includes(e.relation_type)) {
    assert.equal(net.eligible(e),false,e.id);
  }
  if (net.eligible(e)) assert.ok(e.evidence_ids.some(id=>proof.get(id)?.locator &&
    (proof.get(id).url || net.sources.get(proof.get(id).source_id)?.url)),e.id);
}
assert.equal(routes.get('publication_syscoi_post_29134').size,0);
assert.equal(net.search('中国系统工程学会')[0],'organisation_sesc');
assert.equal(net.search('МНИИПУ')[0],'organisation_irias_institute');
assert.equal(net.search('Managing messes')[0],'concept_ackoff_mess');
assert.equal(net.search('A referral is not a visit')[0],'publication_syscoi_post_29833');

// Form connected components using only the edges between the chosen neighbours.
// Repeat from scratch with each candidate for removal, including the end points.
function partition(vertices, adjacency, skip) {
  const seen = new Set([skip]), sets = [];
  for (const k of vertices) {
    if (seen.has(k)) continue;
    const stack = [k], group = [];
    while (stack.length) {
      const here = stack.pop();
      if (seen.has(here)) continue;
      seen.add(here);
      group.push(here);
      stack.push(...adjacency.get(here));
    }
    sets.push(group.sort());
  }
  return sets;
}
let clusterCount=0, separators=0, eligiblePairs=0, comparisons=0;
const index = allowed => {
  const table = new Map([...nodes.keys()].map(id=>[id,new Map()]));
  for (const e of active.filter(allowed)) for (const [a,b] of [[e.source,e.target],[e.target,e.source]]) {
    const links = table.get(a);
    if (!links.has(b)) links.set(b,[]);
    links.get(b).push(e);
  }
  return table;
};
const all = index(net.eligible);
if (raw.release === '0.59') {
  assert.equal([...all.values()].filter(m=>m.size).length,950);
  same([...nodes.values()].filter(n=>n.member && !all.get(n.id).size).map(n=>n.id),['organisation_irias_social']);
}
for (const source of [false,true]) {
  const table = source ? index(e=>net.eligible(e) && sourceOnly(e)) : all;
  for (const [id,incident] of table) {
    const {local,groups,separate} = net.clusters(id,source ? {support:'source'} : {});
    same(local.keys(),incident.keys(),id);
    const adj = new Map();
    for (const [k,claims] of incident) {
      same(ids(local.get(k)),ids(claims),k);
      adj.set(k,[...table.get(k).keys()].filter(other=>incident.has(other)));
    }
    const result = partition([...incident.keys()],adj);
    same(result.filter(row=>row.length===1).flat(),separate,id);
    same(result.filter(row=>row.length>1).map(row=>row.join('~')),groups.map(g=>g.members.slice().sort().join('~')),id);
    for (const group of groups) {
      if (!source) clusterCount++;
      const expected = new Set();
      for (const k of group.members) {
        assert.equal(adj.get(k).length,group.degree.get(k));
        for (const b of adj.get(k)) expected.add([k,b].sort().join('~'));
        const sizes = partition(group.members,adj,k).map(part=>part.length).sort((a,b)=>b-a);
        assert.deepEqual(group.cuts.get(k),sizes.length>1?sizes:undefined,k);
        if (!source && sizes.length>1) separators++;
      }
      same(group.links.map(r=>[r.a,r.b].sort().join('~')),expected,id);
      for (const link of group.links) same(ids(link.edges),ids(table.get(link.a).get(link.b)),id);
    }
    if (source) continue;
    eligiblePairs+=incident.size;
    const byNumber = net.overlaps(id,{over:'subject',rank:'number'});
    const weighted = net.overlaps(id,{over:'subject'});
    same(ids(byNumber),ids(weighted),id);
    comparisons+=weighted.length;
    // Intersect candidate neighbour sets independently. Parallel claims never add weight.
    const partners = new Set();
    for (const k of incident.keys()) for (const b of table.get(k).keys()) if (b!==id) partners.add(b);
    const expected = new Map();
    for (const end of partners) {
      const common = [...incident.keys()].filter(k=>table.get(end).has(k));
      if (common.length>=2) expected.set(end,common);
    }
    same(expected.keys(),ids(weighted),id);
    weighted.forEach((r,i)=>{
      if (i) {
        assert.ok(r.weight<=weighted[i-1].weight);
        assert.ok(byNumber[i].common.length<=byNumber[i-1].common.length);
      }
      same(r.common,expected.get(r.id),id);
      const sum = expected.get(r.id).reduce((z,k)=>z+Math.LN2/Math.log(1+table.get(k).size),0);
      assert.ok(Math.abs(sum/Math.sqrt(incident.size*table.get(r.id).size)-r.weight)<1e-12);
    });
  }
}
const repairs='publication_tees_valuation', wales='publication_syscoi_post_29833', chile='concept_algedonic_chile';
const hospital='resource_sp26_d247bb84f3b2c0fe';
const welsh = net.clusters(wales);
assert.deepEqual(welsh.groups[0].cuts.get(hospital),[2,2]);
assert.deepEqual(welsh.groups.map(g=>g.members.length),[5,4,3]);
assert.deepEqual(net.clusters(wales,{omit:hospital}).groups.map(g=>g.members.length),[4,3,2,2]);
same(net.clusters(wales,{support:'source'}).local.keys(),
     ['concept_organisational_recursion','method_or_methodology_viable_system_model_vsm']);

// Exhaustive depth-first enumeration without shortest-distance pruning.
function enumerate(start,end,opt) {
  const found = new Map(), skip = new Set((opt.omit||'').split('~'));
  function extend(path,legs) {
    const here=path.at(-1);
    if (here===end) {
      if (opt.via && !path.slice(1,-1).includes(opt.via)) return;
      if (opt.basis==='challenge' && !legs.flat().some(e=>net.lens(e)==='challenge')) return;
      found.set(path.join('~'),legs);
      return;
    }
    if (legs.length===opt.limit) return;
    for (const [other,statements] of all.get(here)) {
      if (path.includes(other) || skip.has(other)) continue;
      const filtered=statements.filter(e=>
        (opt.flow!=='needs' || net.strict.has(e.relation_type)) &&
        (!opt.flow || (directed(e) && e.source===here)) &&
        (opt.basis!=='source' || sourceOnly(e)));
      if (filtered.length) extend([...path,other],[...legs,filtered]);
    }
  }
  extend([start],[]);
  return found;
}
let checked=0;
for (const [a,b] of [[repairs,chile],[chile,repairs],['concept_networks','concept_edge_between'],
  ['concept_emergence','concept_autopoiesis'],['concept_wicked_problem','concept_ackoff_mess'],
  ['publication_syscoi_post_29134','publication_fed_session_scopes']]) {
  for (const limit of [1,2,3,4]) for (const filter of [{},{basis:'source'},{basis:'challenge'},
    {flow:'forward'},{flow:'needs'},{omit:wales+'~'+hospital},{via:wales}]) {
    const opt={limit,...filter};
    const expected=enumerate(a,b,opt);
    const rows=net.paths(a,b,opt);
    same(expected.keys(),rows.map(r=>r.key),a+' '+b);
    checked++;
    rows.forEach((r,i)=>{
      assert.equal(new Set(r.ids).size,r.ids.length);
      r.legs.forEach((leg,j)=>same(ids(leg),ids(expected.get(r.key)[j]),r.key));
      assert.equal(r.weight,r.ids.slice(1,-1).reduce((z,k)=>z+all.get(k).size,0));
      assert.equal(r.interpretations,r.legs.filter(leg=>leg.every(api.interpreted)).length);
      if (i) {
        const last=rows[i-1];
        assert.ok((last.legs.length-r.legs.length || last.interpretations-r.interpretations ||
          last.weight-r.weight || last.key.localeCompare(r.key))<0);
      }
    });
  }
}
assert.equal(net.paths(repairs,chile,{limit:2}).length,2);
assert.equal(net.paths(repairs,chile,{limit:2,omit:wales}).length,1);
assert.equal(net.paths(repairs,chile,{limit:2,basis:'source'}).length,0);
assert.equal(net.paths(repairs,chile,{limit:2,flow:'forward'}).length,0);
assert.ok(net.paths(repairs,chile,{basis:'challenge'}).length);
assert.ok(net.paths('concept_networks','concept_edge_between',{flow:'needs'}).length);
assert.equal(net.paths(repairs,repairs).length,0);
assert.equal(net.paths('missing',chile).length,0);
assert.equal(net.paths(repairs,chile,{omit:repairs}).length,0);
const selected=net.paths(repairs,chile,{via:wales,limit:2})[0];
assert.ok(net.repeated(selected.legs).length);
assert.equal(net.repeated([[...selected.legs.flat(),...selected.legs.flat()]]).length,0);
// Two records of the Lorenz paper. A link to a different document on a proof
// must not inherit the DOI of the source record.
const copy = (id,sid,url) => {
  net.evidence.set(id,{id,source_id:sid,locator:'p. 130',url});
  return [{evidence_ids:[id]}];
};
const journal=net.sources.get('src_u37_lorenz_1963'), manuscript=net.sources.get('src_routes_l63mit');
assert.equal(api.doiLink(journal),'');
assert.equal(api.doiLink(manuscript,'https://example.org/other'),'');
assert.equal(api.doiLink({doi:'10.1234/xy'}),'');
const record=api.doiLink(manuscript,manuscript.url+'#page=1');
assert.equal(new URL(record).origin,'https://doi.org');
assert.equal(decodeURIComponent(new URL(record).pathname.slice(1)),manuscript.doi);
for (const p of raw.evidence) {
  const source = net.sources.get(p.source_id);
  const url = api.doiLink(source,p.url);
  if (url) {
    assert.equal(new URL(url).origin,'https://doi.org');
    assert.equal(decodeURIComponent(new URL(url).pathname.slice(1)),source.doi);
  }
}
const first=copy('test-one','src_u37_lorenz_1963');
const second=copy('test-two','src_routes_l63mit');
assert.equal(net.repeated([first,second]).length,1);
assert.equal(net.repeated([first,copy('test-other','src_routes_l63mit','https://example.org/other')]).length,0);
assert.equal(net.repeated([copy('t1','src_routes_l63mit','https://example.org/p#1'),
                           copy('t2','src_u37_lorenz_1963','https://example.org/p#2')]).length,1);
console.log({reading_entries:[...all.values()].filter(m=>m.size).length,eligible_pairs:eligiblePairs/2,
  connected_groups:clusterCount,local_cuts:separators,subject_comparisons:comparisons/2,path_checks:checked});
require('./test_neighbourhood_exercises.cjs');
