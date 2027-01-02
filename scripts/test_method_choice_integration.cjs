'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const modulePromise = import(pathToFileURL(path.join(__dirname, 'build_method_choice.mjs')).href);
const beacon = '<script defer src="https://transduction.systems/events/analytics.js"></script>';

test('practice link is additive, repeatable, and restored after the legacy generator', async () => {
  const { projectPractice, entryLink, marker } = await modulePromise;
  const before = '<!doctype html><link rel="canonical" href="https://transduction.systems/systems-thinking/practice/"><main id="main"><p>Existing case</p></main><footer>Keep me</footer>';
  const after = projectPractice(before);
  assert.equal(after.replace(entryLink, ''), before);
  assert.equal(projectPractice(after), after);
  assert.equal(after.split(marker).length - 1, 1);
  assert.equal(projectPractice(before), after, 'a fresh legacy projection receives the same last-step link');
  assert.throws(() => projectPractice(after.replace('try a first step', 'human edited this entry')), /edited/);
  assert.throws(() => projectPractice(after + marker), /duplicated/);
});

test('sitemap addition preserves existing routes and rejects duplicate or malformed entries', async () => {
  const { projectSitemap, canonical } = await modulePromise;
  const before = '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://transduction.systems/</loc></url></urlset>';
  const after = projectSitemap(before);
  assert.equal(projectSitemap(after), after);
  assert.equal(after.split(canonical).length - 1, 1);
  assert.ok(after.includes('<loc>https://transduction.systems/</loc>'));
  assert.throws(() => projectSitemap(after.replace('</urlset>', '<url><loc>' + canonical + '</loc></url></urlset>')), /duplicated/);
  assert.throws(() => projectSitemap('not xml'), /urlset/);
});

test('build and validation run the extension after existing generators', () => {
  const make = fs.readFileSync(path.join(root, 'Makefile'), 'utf8').replaceAll('\r\n', '\n');
  const build = make.match(/^build:([^\n]*)\n([^\n]*)/m);
  assert.ok(build && build[1].trimEnd().endsWith('apply-modelling-depth-46 apply-syscoi-relationships apply-syscoi-recovery-48 apply-syscoi-revision-49 apply-syscoi-intake-50 apply-syscoi-intake-51 apply-syscoi-intake-52 apply-syscoi-intake-53 apply-syscoi-intake-54 apply-syscoi-intake-55 apply-syscoi-intake-56 apply-syscoi-intake-57 apply-neighbourhoods-58 apply-neighbourhoods-59 apply-syscoi-intake-60 apply-syscoi-intake-61 apply-syscoi-intake-62'));
  assert.equal(build[2], '\t$(MAKE) apply-method-choice');
  assert.ok(make.includes('\t$(MAKE) apply-method-choice\n\t$(MAKE) reader-navigation'));
  assert.ok(make.includes('python3 scripts/validate_modelling_depth_46.py'), 'Preserve the upstream 0.46 gate');
  const validate = make.slice(make.indexOf('\nvalidate: build-base'), make.indexOf('\napply-missing-entry-reports:'));
  const order = ['python3 scripts/validate_modelling_depth_46.py', '$(MAKE) apply-syscoi-relationships', 'python3 scripts/validate_syscoi_relationships.py', '$(MAKE) apply-syscoi-recovery-48', 'python3 scripts/validate_syscoi_recovery_48.py', '$(MAKE) apply-syscoi-revision-49', 'python3 scripts/validate_syscoi_revision_49.py', '$(MAKE) apply-syscoi-intake-50', 'python3 scripts/validate_syscoi_intake_50.py', '$(MAKE) apply-syscoi-intake-51', 'python3 scripts/validate_syscoi_intake_51.py', '$(MAKE) apply-syscoi-intake-52', 'python3 scripts/validate_syscoi_intake_52.py', '$(MAKE) apply-syscoi-intake-53', 'python3 scripts/validate_syscoi_intake_53.py', '$(MAKE) apply-syscoi-intake-54', 'python3 scripts/validate_syscoi_intake_54.py', '$(MAKE) apply-syscoi-intake-55', 'python3 scripts/validate_syscoi_intake_55.py', '$(MAKE) apply-syscoi-intake-56', 'python3 scripts/validate_syscoi_intake_56.py', '$(MAKE) apply-syscoi-intake-57', 'python3 scripts/validate_syscoi_intake_57.py', '$(MAKE) apply-neighbourhoods-58', 'python3 scripts/validate_neighbourhoods_58.py', '$(MAKE) apply-neighbourhoods-59', 'python3 scripts/validate_neighbourhoods_59.py', '$(MAKE) apply-syscoi-intake-60', 'python3 scripts/validate_syscoi_intake_60.py', '$(MAKE) apply-syscoi-intake-61', 'python3 scripts/validate_syscoi_intake_61.py', '$(MAKE) apply-syscoi-intake-62', 'python3 scripts/validate_syscoi_intake_62.py', '$(MAKE) reader-navigation', '$(MAKE) validate-method-choice'];
  assert.ok(order.every((step, i) => validate.includes(step) && (!i || validate.indexOf(order[i - 1]) < validate.indexOf(step))));
  assert.ok(validate.trimEnd().endsWith('$(MAKE) validate-method-choice'));
  assert.ok(make.includes('apply-method-choice:\n\tnode scripts/build_method_choice.mjs'));
  assert.ok(make.includes('validate-method-choice:\n\tnode scripts/validate_method_choice.mjs'));
  for (const name of ['validate.yml', 'pages.yml']) {
    const workflow = fs.readFileSync(path.join(root, '.github/workflows', name), 'utf8');
    assert.ok(workflow.includes('node --test scripts/test_method_choice_integration.cjs'), name);
    assert.ok(workflow.includes('validation/method-choice/'), name);
  }
});

test('navigation verification rejects marker-only practice pages and URLs hidden in XML comments or CDATA', async () => {
  const { verifyNavigation, canonical, marker, entryLink, projectSitemap } = await modulePromise;
  const practice = '<main>' + entryLink + '</main>';
  const sitemap = '<urlset><url><loc>' + canonical + '</loc><lastmod>2026-12-02</lastmod></url></urlset>';
  assert.doesNotThrow(() => verifyNavigation(practice, sitemap));
  assert.throws(() => verifyNavigation('<main>' + marker + '</main>', sitemap), /actual integration link/);
  assert.throws(() => verifyNavigation(practice, '<urlset><!-- <url><loc>' + canonical + '</loc></url> --></urlset>'), /actual method-choice URL/);
  assert.throws(() => verifyNavigation(practice, '<urlset><![CDATA[<url><loc>' + canonical + '</loc></url>]]></urlset>'), /actual method-choice URL/);
  assert.throws(() => projectSitemap('<urlset><!-- <loc>' + canonical + '</loc> --></urlset>'), /not a sitemap location/);
});

test('maintained publication projection has one discoverable route and matching local assets', async () => {
  const { canonical, marker, packagePath, routePath, files } = await modulePromise;
  const source = path.join(root, packagePath, 'public');
  const destination = path.join(root, routePath);
  const html = fs.readFileSync(path.join(destination, 'index.html'), 'utf8');
  assert.ok(html.includes('rel="canonical" href="' + canonical + '"'));
  assert.ok(!/name="robots"[^>]+noindex/.test(html));
  assert.ok(!html.includes('<meta name="tangle-export" content="offline">'));
  const practice = fs.readFileSync(path.join(root, 'docs/systems-thinking/practice/index.html'), 'utf8');
  const sitemap = fs.readFileSync(path.join(root, 'docs/sitemap.xml'), 'utf8');
  assert.equal(practice.split(marker).length - 1, 1);
  assert.equal(sitemap.split(canonical).length - 1, 1);
  const names = files(source);
  assert.deepEqual(files(destination), names);
  for (const name of names) {
    let a = fs.readFileSync(path.join(source, name));
    let b = fs.readFileSync(path.join(destination, name));
    if (name.endsWith('.html')) {
      a = a.toString('utf8').replaceAll(beacon, '');
      b = b.toString('utf8').replaceAll(beacon, '');
    }
    assert.deepEqual(b, a, name);
  }
});

test('offline publication boundary remains separate from the ordinary online route', () => {
  const transform = fs.readFileSync(path.join(root, 'scripts/inject-visit-analytics.py'), 'utf8');
  assert.ok(transform.includes('offline_marker'));
  assert.ok(transform.includes('<meta name="tangle-export" content="offline">'));
  const guide = fs.readFileSync(path.join(root, 'docs/reading/whose-change-whose-evidence/portable-guide.html'), 'utf8');
  assert.ok(guide.includes('<meta name="tangle-export" content="offline">'));
  assert.ok(!guide.includes(beacon));
});
