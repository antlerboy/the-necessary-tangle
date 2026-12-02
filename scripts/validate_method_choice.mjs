import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { packagePath, project } from './build_method_choice.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, packagePath);
const evidence = path.join(root, 'validation/method-choice');
fs.mkdirSync(evidence, { recursive: true });
const run = (args, cwd = root) => {
  const result = execFileSync(process.execPath, args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  process.stdout.write(result);
  return result;
};
run([path.join(source, 'build.mjs')], source);
const offlineEntry = fs.readFileSync(path.join(source, 'public/index.html'), 'utf8');
assert.ok(offlineEntry.includes('<meta name="tangle-export" content="offline">'), 'The stage/offline projection must preserve the publication boundary.');
assert.ok(!offlineEntry.includes('rel="canonical"'), 'The stage/offline projection must not assert the public canonical.');
const tests = fs.readdirSync(path.join(source, 'test')).filter(name => name.endsWith('.test.cjs')).sort().map(name => path.join(source, 'test', name));
if (!tests.length) throw new Error('Maintained method-choice tests are missing.');
fs.writeFileSync(path.join(evidence, 'source-tests.tap'), run(['--test', '--test-reporter=tap', ...tests], source), 'utf8');
const projection = project(root);
fs.writeFileSync(path.join(evidence, 'integration-tests.tap'), run(['--test', '--test-reporter=tap', 'scripts/test_method_choice_integration.cjs']), 'utf8');
const report = { status: 'passed', companion_edition: '0.02', source_test_files: tests.length, source_tests: 'passed', integration_tests: 'passed', offline_export_marker: 'present only in the stage/offline projection', ...projection, publication: 'not implied by local validation', human_practitioner_acceptance: 'not recorded' };
fs.writeFileSync(path.join(evidence, 'integration.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(report));
