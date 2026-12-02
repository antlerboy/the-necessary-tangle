'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const examples = JSON.parse(fs.readFileSync(path.join(root,'data/examples.json')));
const sources = JSON.parse(fs.readFileSync(path.join(root,'data/sources.json')));
const dir=path.join(root,'public');
const html=()=>fs.readFileSync(path.join(dir,'index.html'),'utf8');
const ids=s=>[...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
test('all original exercises are distinct, complete, and source-linked',()=>{
 assert.equal(examples.length,17);assert.equal(new Set(examples.map(x=>x.id)).size,17);
 for(const e of examples){assert.ok(e.situation.length>90,e.id);assert.ok(e.steps.length>=4,e.id);for(const s of e.steps){assert.ok(s.action&&s.output,e.id);}
 for(const key of ['questions','pitfalls','checks','worksheet','sourceKeys'])assert.ok(e[key].length>=1,e.id+key);
 for(const key of e.sourceKeys)assert.ok(sources[key],e.id+' missing '+key);
 assert.ok(e.exampleOutput&&e.next&&e.kind&&e.notFor,e.id);
 }
});
test('source records retain attribution, primary URL, and access limits',()=>{
 assert.equal(Object.keys(sources).length,17);
 for(const [key,s] of Object.entries(sources)){assert.ok(s.title&&s.authors&&s.locator&&s.distinction&&s.rights&&s.status,key);assert.equal(new URL(s.url).protocol,'https:');}
});
test('static page exposes all content, a single main heading, and unique IDs',()=>{
 const page=html();assert.equal((page.match(/<h1\b/g)||[]).length,1);const all=ids(page);assert.equal(all.length,new Set(all).size);
 for(const e of examples){assert.ok(all.includes('method-'+e.id),e.id);assert.ok(page.includes(e.exampleOutput.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;").slice(0,60)) || page.includes(e.exampleOutput.slice(0,50)),e.id);}
});
test('anchors and local assets/downloads resolve',()=>{
 const page=html();const all=new Set(ids(page));
 for(const m of page.matchAll(/(?:href|src)="([^"]+)"/g)){
  const url=m[1].replaceAll('&amp;','&');
  if(url.startsWith('#')){assert.ok(all.has(url.slice(1)),url);continue;}
  if(/^https?:/.test(url)){new URL(url);continue;}
  const file=path.resolve(dir,url.split('#')[0]);assert.ok(file.startsWith(dir+path.sep),url);assert.ok(fs.existsSync(file),url);
 }
});
test('each editable worksheet has an associated label and export metadata',()=>{
 const page=html();
 const labels=new Set([...page.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map(m=>m[1]));
 const fields=[...page.matchAll(/<textarea\b([^>]*)>/g)];
 assert.equal(fields.length,examples.reduce((n,e)=>n+e.worksheet.length,0));
 for(const [,attrs]of fields){const id=attrs.match(/\bid="([^"]+)"/)?.[1];assert.ok(labels.has(id),id);assert.ok(attrs.includes('data-method=')&&attrs.includes('data-prompt='),id);}
});
test('staging SEO and feedback boundaries are explicit',()=>{
 const page=html();assert.ok(/name="robots"[^>]+noindex/.test(page));assert.ok(!/rel="canonical"/.test(page));assert.ok(page.includes('aria-label="Open updates"'));
 assert.ok(page.includes('github.com/antlerboy/the-necessary-tangle/issues/2'));assert.ok(/AI.assist/i.test(page));assert.ok(/not recorded|not.*reviewed|awaiting|not yet/i.test(page));
});
test('offline text contains every exercise and blank sheet omits worked answers',()=>{
 const library=fs.readFileSync(path.join(dir,'library.txt'),'utf8');const blank=fs.readFileSync(path.join(dir,'worksheets.txt'),'utf8');
 for(const e of examples){assert.ok(library.includes(e.title),e.id);assert.ok(library.includes(e.exampleOutput),e.id);assert.ok(blank.includes(e.title),e.id);assert.ok(!blank.includes(e.exampleOutput),e.id);}
});
test('no private source paths, email addresses, remote scripts, or client data included',()=>{
 const page=html();assert.ok(!/OneDrive|SharePoint|[A-Z]:[\\]|accounts@|ben_t/i.test(page));
 assert.ok(!/<script[^>]+src="https?:/i.test(page));assert.ok(!/\beval\(/.test(fs.readFileSync(path.join(root,'assets/app.js'),'utf8')));
});

