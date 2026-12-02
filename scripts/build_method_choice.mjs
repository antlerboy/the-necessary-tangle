import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const packagePath = 'sources/practice-pack/method-choice-20261201';
export const routePath = 'docs/systems-thinking/method-choice';
export const canonical = 'https://transduction.systems/systems-thinking/method-choice/';
export const marker = '<!-- method-choice-20261201 -->';
export const entryLink = marker + '<section id="method-choice-route"><h2>Start with your situation</h2><p><a href="../method-choice/">Choose an approach, try a first step, and check what the result supports</a>. Original synthetic exercises, worksheets, and primary-source routes extend this practice pack.</p></section><!-- /method-choice-20261201 -->';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function projectPractice(text) {
  if (!text.includes('https://transduction.systems/systems-thinking/practice/') || !text.includes('id="main"')) throw new Error('Unexpected canonical practice page.');
  if (text.includes(marker)) {
    if (!text.includes(entryLink) || text.split(marker).length !== 2) throw new Error('Existing method-choice entry was edited or duplicated; review it before rebuilding.');
    return text;
  }
  if (text.split('</main>').length !== 2) throw new Error('Expected one practice main element.');
  return text.replace('</main>', entryLink + '</main>');
}

export function projectSitemap(text) {
  const occurrences = text.split(canonical).length - 1;
  if (occurrences > 1) throw new Error('Method-choice sitemap route is duplicated.');
  if (occurrences === 1) {
    const active = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
    if (!active.includes('<loc>' + canonical + '</loc>')) throw new Error('Method-choice route is not a sitemap location.');
    return text;
  }
  if (text.split('</urlset>').length !== 2) throw new Error('Expected one sitemap urlset.');
  return text.replace('</urlset>', '<url><loc>' + canonical + '</loc><lastmod>2026-12-02</lastmod></url></urlset>');
}

export function verifyNavigation(practice, sitemap) {
  if (!practice.includes(entryLink) || practice.split(marker).length !== 2) throw new Error('Practice navigation must contain the actual integration link exactly once.');
  const active = sitemap.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const escaped = canonical.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const location = new RegExp('<url>\\s*<loc>' + escaped + '</loc>(?:\\s*<lastmod>[^<]+</lastmod>)?\\s*</url>', 'g');
  if ([...active.matchAll(location)].length !== 1 || active.split(canonical).length !== 2) throw new Error('Sitemap navigation must contain one actual method-choice URL entry.');
}

export function files(base, prefix = '') {
  return fs.readdirSync(path.join(base, prefix), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap(entry => {
    if (entry.isSymbolicLink()) throw new Error('Generated output must not contain symbolic links.');
    const name = path.join(prefix, entry.name);
    return entry.isDirectory() ? files(base, name) : [name];
  });
}

export function project(target = root, { runBuild = true } = {}) {
  const source = path.join(target, packagePath);
  if (!fs.existsSync(path.join(source, 'build.mjs'))) throw new Error('Install the reviewed maintained method-choice source before running this target.');
  if (runBuild) execFileSync(process.execPath, [path.join(source, 'build.mjs'), '--publish-mode'], { cwd: source, stdio: 'inherit' });
  const generated = path.join(source, 'public');
  const entry = fs.readFileSync(path.join(generated, 'index.html'), 'utf8');
  if (!entry.includes('rel="canonical" href="' + canonical + '"') || /name="robots"[^>]+noindex/.test(entry)) throw new Error('Expected an indexed publication projection at the canonical route.');
  if (entry.includes('<meta name="tangle-export" content="offline">')) throw new Error('The ordinary online route must not be marked as an offline export.');
  const practiceFile = path.join(target, 'docs/systems-thinking/practice/index.html');
  const sitemapFile = path.join(target, 'docs/sitemap.xml');
  const practice = projectPractice(fs.readFileSync(practiceFile, 'utf8'));
  const sitemap = projectSitemap(fs.readFileSync(sitemapFile, 'utf8'));
  verifyNavigation(practice, sitemap);
  const names = files(generated);
  const destination = path.join(target, routePath);
  if (fs.existsSync(destination)) {
    for (const name of files(destination)) if (!names.includes(name)) throw new Error('Unexpected file in the generated route: ' + name);
  }
  for (const name of names) {
    const output = path.join(destination, name);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(path.join(generated, name), output);
  }
  fs.writeFileSync(practiceFile, practice, 'utf8');
  fs.writeFileSync(sitemapFile, sitemap, 'utf8');
  return { route: '/systems-thinking/method-choice/', generated_files: names.length, graph_records_added: 0 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(project()));
