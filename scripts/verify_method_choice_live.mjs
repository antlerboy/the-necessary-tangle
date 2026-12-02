import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { canonical, packagePath, files, verifyNavigation } from './build_method_choice.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const expectedCommit = process.env.DEPLOY_COMMIT;
if (!/^[0-9a-f]{40}$/.test(expectedCommit || '')) throw new Error('DEPLOY_COMMIT must identify the exact authorised deployed revision.');
const beacon = '<script defer src="https://transduction.systems/events/analytics.js"></script>';
const receipts = [];
async function read(url) {
  const response = await fetch(url, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, url);
  assert.equal(response.url, url, 'Unexpected redirect: ' + url);
  const bytes = Buffer.from(await response.arrayBuffer());
  receipts.push({ url, status: response.status, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length });
  return bytes;
}
const deployment = JSON.parse((await read('https://transduction.systems/deployment.json')).toString('utf8'));
assert.equal(deployment.commit, expectedCommit, 'The site is not serving the requested revision.');
const generated = path.join(root, packagePath, 'public');
for (const name of files(generated)) {
  const url = canonical + (name === 'index.html' ? '' : name.split(path.sep).map(encodeURIComponent).join('/'));
  let actual = await read(url);
  let expected = fs.readFileSync(path.join(generated, name));
  if (name.endsWith('.html')) {
    actual = actual.toString('utf8').replaceAll(beacon, '');
    expected = expected.toString('utf8').replaceAll(beacon, '');
    assert.ok(actual.includes('rel="canonical" href="' + canonical + '"'));
    assert.ok(!/name="robots"[^>]+noindex/.test(actual));
    assert.ok(!actual.includes('<meta name="tangle-export" content="offline">'));
  }
  assert.deepEqual(actual, expected, 'Served asset differs from the exact source projection: ' + name);
}
const practice = (await read('https://transduction.systems/systems-thinking/practice/')).toString('utf8');
const sitemap = (await read('https://transduction.systems/sitemap.xml')).toString('utf8');
verifyNavigation(practice, sitemap);
const result = { status: 'passed', expected_commit: expectedCommit, route: canonical, checked: receipts };
const evidence = path.join(root, 'validation/method-choice');
fs.mkdirSync(evidence, { recursive: true });
fs.writeFileSync(path.join(evidence, 'live.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(result));
