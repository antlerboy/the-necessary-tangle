'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');fs.mkdirSync(path.join(root,'test-results'),{recursive:true});const fixture=fs.mkdtempSync(path.join(root,'test-results/integration-fixture-'));
const source=process.env.METHOD_CHOICE_PRACTICE_PAGE;
fs.mkdirSync(path.join(fixture,'docs/systems-thinking/practice'),{recursive:true});
const before=source?fs.readFileSync(source,'utf8'):'<!doctype html><html><head><link rel="canonical" href="https://transduction.systems/systems-thinking/practice/"></head><body><main id="main"><p>Synthetic practice fixture</p></main></body></html>';
const target=path.join(fixture,'docs/systems-thinking/practice/index.html');
fs.writeFileSync(target,before);
const run=(args,expected=0)=>{const r=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',windowsHide:true});assert.equal(r.status,expected,r.stdout+r.stderr);return r.stdout;};
try{
run(['build.mjs','--publish-mode']);
const publish=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
assert.ok(publish.includes('rel="canonical"'));assert.ok(!publish.includes('content="noindex'));
const dry=JSON.parse(run(['integrate.mjs','--target='+fixture]));
assert.equal(dry.mode,'dry-run');assert.equal(fs.readFileSync(target,'utf8'),before);
const first=JSON.parse(run(['integrate.mjs','--target='+fixture,'--apply']));
const after=fs.readFileSync(target,'utf8');
assert.equal((after.match(/id="method-choice-route"/g)||[]).length,1);
assert.equal(after.replace(/<!-- method-choice-20261201 -->[\s\S]*?<!-- \/method-choice-20261201 -->/,''),before);
run(['integrate.mjs','--target='+fixture,'--apply']);
assert.equal(fs.readFileSync(target,'utf8'),after);
const copied=path.join(fixture,'docs/systems-thinking/method-choice/index.html');
fs.appendFileSync(copied,'<!-- Synthetic human edit -->');
run(['integrate.mjs','--target='+fixture,'--apply'],1);
assert.equal(fs.readFileSync(target,'utf8'),after);
const report={status:'passed',dryRunNoMutation:true,sourcePagePreservedApartFromMarkedLink:true,repeatApplyIdempotent:true,differingDestinationRefused:true,publicationCanonicalAndRobots:true,fixtureOnly:true,input:source?'public practice page from authorised checkout':'synthetic practice fixture',practiceBeforeSha256:createHash('sha256').update(before).digest('hex'),practiceAfterSha256:createHash('sha256').update(after).digest('hex'),publicFiles:first.publicFiles};
fs.writeFileSync(path.join(root,'test-results/integration-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{run(['build.mjs']);}
