'use strict';
import {existsSync, readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync} from 'node:fs';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root = dirname(fileURLToPath(import.meta.url));
const targetArg = process.argv.find(a => a.startsWith('--target='));
if (!targetArg) throw new Error('Supply --target=<authorised TNT checkout>. Default is dry run; only its exclusive owner may add --apply.');
const target = resolve(targetArg.slice('--target='.length));
const practice = join(target, 'docs/systems-thinking/practice/index.html');
const html = readFileSync(practice, 'utf8');
if (!html.includes('https://transduction.systems/systems-thinking/practice/') || !html.includes('id="main"')) throw new Error('Target does not match the recovered canonical practice page.');
const marker = '<!-- method-choice-20261201 -->';
const insert = marker + '<section id="method-choice-route"><h2>Start with your situation</h2><p><a href="../method-choice/">Choose an approach, try a first step, and check what the result supports</a>. Original synthetic exercises, worksheets, and primary-source routes extend this practice pack.</p></section><!-- /method-choice-20261201 -->';
if (html.includes(marker) && !html.includes(insert)) throw new Error('An existing integration was edited. Review it rather than overwriting.');
const next = html.includes(marker) ? html : html.replace('</main>', insert + '</main>');
if (!next.includes(insert)) throw new Error('No safe insertion point found.');
const from = join(root, 'public');
if (!existsSync(join(from, 'index.html'))) throw new Error('Run node build.mjs --publish-mode first.');
const entry = readFileSync(join(from, 'index.html'), 'utf8');
if (!entry.includes('rel="canonical"') || entry.includes('content="noindex')) throw new Error('Integration requires an explicitly built publish-mode projection.');
const destination = join(target, 'docs/systems-thinking/method-choice');
const sourceDestination = join(target, 'sources/practice-pack/method-choice-20261201');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function files(base, prefix = '') {return readdirSync(join(base, prefix), {withFileTypes:true}).flatMap(x => x.isDirectory() ? files(base, join(prefix,x.name)) : [join(prefix,x.name)]);}
for (const file of files(from)) {
  const to = join(destination, file);
  if (existsSync(to) && sha(readFileSync(to)) !== sha(readFileSync(join(from,file)))) throw new Error('Existing destination differs: ' + file);
}
const sourceFiles = ['build.mjs','integrate.mjs','README.md',...files(join(root,'assets')).map(x=>join('assets',x)),...files(join(root,'lib')).map(x=>join('lib',x)),...files(join(root,'data')).map(x=>join('data',x)),...files(join(root,'test')).map(x=>join('test',x))];
for(const file of sourceFiles) {
  const to=join(sourceDestination,file);
  if(existsSync(to)&&sha(readFileSync(to))!==sha(readFileSync(join(root,file)))) throw new Error('Existing maintained source differs: '+file);
}
const report={mode:process.argv.includes('--apply')?'applied':'dry-run',target,practiceBefore:sha(html),practiceAfter:sha(next),newReaderRoute:'/systems-thinking/method-choice/',publicFiles:files(from).length,maintenance:'Run sources/practice-pack/method-choice-20261201/build.mjs --publish-mode then integrate.mjs --target=<checkout> --apply after the final existing practice generator.'};
if (process.argv.includes('--apply')) {
  const checkpoints=join(root,'integration-checkpoints'); mkdirSync(checkpoints,{recursive:true});
  const backup=join(checkpoints,sha(html)+'.html'); if(!existsSync(backup))writeFileSync(backup,html);
  cpSync(from,destination,{recursive:true});
  sourceFiles.forEach(file=>{const to=join(sourceDestination,file);mkdirSync(dirname(to),{recursive:true});if(resolve(join(root,file))!==resolve(to))cpSync(join(root,file),to);});
  writeFileSync(practice,next);
  writeFileSync(join(checkpoints,'last-receipt.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report,null,2));

