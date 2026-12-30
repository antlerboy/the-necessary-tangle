'use strict';
const assert = require('node:assert/strict');
const {pairs, measure, project} = require('../docs/neighbourhoods/counting.js');
const {challenge, readSettings, address} = require('../docs/neighbourhoods/variety.js');

const labels=['0','1','2','3','4'];
const subsets = items => Array.from({length:2**items.length},(_,mask)=>items.filter((x,i)=>mask & (1<<i)));
assert.equal(pairs.length,10);
const records=subsets(labels).filter(s=>s.length>=2);
assert.equal(records.length,26);
assert.equal(new Set(records.map(s=>project(s).join('.'))).size,26);
assert.deepEqual(project('013'),['01','03','13']);
let triangles=0;
const networks=subsets(pairs);
const totals=Array(11).fill(0);
for (const links of networks) totals[links.length]++;
assert.deepEqual(totals,[1,10,45,120,210,252,210,120,45,10,1]);
for (const links of networks) {
  const m = measure(links);
  const adj = labels.map(k=>labels.filter(j=>links.includes(j+k) || links.includes(k+j)));
  assert.deepEqual(m.degrees,adj.map(row=>row.length));
  assert.equal(m.isolated,adj.filter(row=>!row.length).length);
  assert.equal(m.ways,totals[links.length]);
  const seen = new Set();
  let groups=0;
  for (const k of labels) {
    if (!adj[k].length || seen.has(k)) continue;
    groups++;
    const queue=[k];
    for (const i of queue) if (!seen.has(i)) {
      seen.add(i);
      queue.push(...adj[i]);
    }
  }
  assert.equal(m.groups,groups);
  const triples=records.filter(s=>s.length===3 && s.every(i=>s.every(j=>i===j || adj[i].includes(j))));
  assert.equal(m.triangles,triples.length);
  triangles+=m.triangles;
}
assert.equal(triangles,1280);

// For each physical arrangement, check every rule using integer quarter-turns.
const dials={dial:[0,1,2,3], bits:[0,1,2,3], joined:[0,3], half:[0,2], slip:[0,1,2,2]};
let exercises=0, tried=0;
for (const [kit,moves] of Object.entries(dials)) for (const read of ['full','pair','none']) for (const stop of ['free','catch']) {
  const settings={kit,read,stop};
  const one=challenge(settings);
  const desired=[0,1,2,3].map(gust=>stop==='catch' ? (gust<2?0:2) : gust);
  const lights=desired.map(gust=>read==='none'?0:read==='pair'?Math.floor(gust/2):gust);
  const unique=[...new Set(lights)];
  assert.deepEqual(one.light,lights);
  assert.deepEqual(one.observations,unique);
  assert.equal(one.rules.length,moves.length**unique.length);
  assert.equal(one.rules.length,new Set(one.rules.map(r=>r.rule)).size);
  const buckets=[0,0,0,0,0];
  let least=4, highest=0;
  for (const r of one.rules) {
    const turn=lights.map(light=>moves[Number(r.rule[unique.indexOf(light)])]);
    const end=desired.map((start,i)=>(start-turn[i]+4)%4);
    const hits=end.filter(d=>!d).length;
    const spread=new Set(end).size;
    assert.deepEqual(r,{rule:r.rule,turn,end,hits,spread});
    highest=Math.max(highest,hits);
    least=Math.min(least,spread);
    buckets[hits]++;
    tried++;
  }
  assert.deepEqual(one.histogram,buckets);
  assert.equal(one.fewest,least);
  assert.equal(one.best.hits,highest);
  const link=new URL(address(settings,one.best.rule),'https://example.org/');
  const result=readSettings(link.search);
  assert.deepEqual(result.settings,settings);
  assert.deepEqual(result.current,one.best);
  assert.ok(!result.invalid);
  exercises++;
}
const full=readSettings('?rule=0123');
assert.equal(full.current.hits,4);
assert.equal(full.data.rules.length,256);
assert.equal(full.data.histogram[4],1);
assert.equal(readSettings('?rule=1230').current.spread,1);
assert.equal(readSettings('?rule=1230').current.hits,0);
assert.equal(readSettings('?read=pair&rule=02').data.best.hits,2);
assert.ok(readSettings('?read=pair&kit=half&stop=catch&rule=02').invalid);
assert.equal(readSettings('?read=pair&kit=half&stop=catch&rule=01').current.hits,4);
assert.equal(readSettings('?kit=slip&rule=0123').data.best.hits,3);
assert.ok(readSettings('?read=toString&kit=missing&rule=9999').invalid);
console.log({records:records.length,networks:networks.length,triangles,arrangements:exercises,rules:tried});
