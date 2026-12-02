import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { concerns, choose } = require('./lib/method-choice.js');
const publishMode = process.argv.includes('--publish-mode');
const unknown = process.argv.slice(2).filter(arg => arg !== '--publish-mode');
if (unknown.length) throw new Error(`Unknown build option: ${unknown.join(', ')}`);
const publicDir = path.join(root, 'public');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = rows => `<ul>${rows.map(row => `<li>${esc(row)}</li>`).join('')}</ul>`;
const readData = name => {
  const preferred = path.join(root, 'data', name);
  const fallback = path.join(root, '..', name);
  const file = fs.existsSync(preferred) ? preferred : fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
};
const examples = readData('examples.json');
const sources = readData('sources.json');
if (!Array.isArray(examples) || examples.length !== 17) throw new Error('Expected 17 developed examples.');
if (!sources || Array.isArray(sources) || typeof sources !== 'object') throw new Error('Sources must be keyed records.');
const byId = new Map();
for (const example of examples) {
  if (!/^[a-z][a-z0-9-]*$/.test(example.id) || byId.has(example.id)) throw new Error(`Invalid or duplicate method ID: ${example.id}`);
  for (const key of ['title', 'kind', 'situation', 'why', 'notFor', 'exampleOutput', 'next']) {
    if (typeof example[key] !== 'string' || !example[key].trim()) throw new Error(`${example.id}: missing ${key}`);
  }
  for (const key of ['requires', 'steps', 'questions', 'pitfalls', 'checks', 'worksheet', 'sourceKeys']) {
    if (!Array.isArray(example[key]) || !example[key].length) throw new Error(`${example.id}: missing ${key}`);
  }
  for (const step of example.steps) if (!step.action || !step.output) throw new Error(`${example.id}: incomplete worked step`);
  for (const key of example.sourceKeys) {
    const source = sources[key];
    if (!source) throw new Error(`${example.id}: missing source ${key}`);
    for (const field of ['title', 'authors', 'url', 'locator', 'distinction', 'rights', 'status']) {
      if (typeof source[field] !== 'string' || !source[field].trim()) throw new Error(`${key}: missing source ${field}`);
    }
    if (!/^https:\/\//.test(source.url)) throw new Error(`${key}: source URL must use HTTPS`);
  }
  if (example.practicePath && !/^[a-z0-9-]+\/$/.test(example.practicePath)) throw new Error(`${example.id}: invalid practice path`);
  byId.set(example.id, example);
}
for (const [key, concern] of Object.entries(concerns)) {
  if (!concern.label || !concern.why || !Array.isArray(concern.methods)) throw new Error(`Invalid concern: ${key}`);
  for (const id of concern.methods) if (!byId.has(id)) throw new Error(`Concern ${key} refers to unknown method ${id}`);
  const sample = choose({ concern: key, purposeAgreed: true, excluded: false, bounded: true });
  if (!sample || !Array.isArray(sample.methods) || sample.methods.some(id => !byId.has(id))) throw new Error(`Invalid decision output for ${key}`);
}

const methodLink = id => `<a href="#method-${esc(id)}">${esc(byId.get(id).title)}</a>`;
function sourceHtml(key) {
  const source = sources[key];
  const year = source.year == null ? '' : ` (${source.year})`;
  return `<article class="source" id="source-${esc(key)}"><h3><a href="${esc(source.url)}">${esc(source.title)}</a></h3><p>${esc(source.authors)}${esc(year)}</p><p><strong>Where to look:</strong> ${esc(source.locator)}</p><p><strong>Conceptual distinction:</strong> ${esc(source.distinction)}</p><p><strong>Rights:</strong> ${esc(source.rights)}</p><p><strong>What was checked:</strong> ${esc(source.status)}</p></article>`;
}
function worksheetHtml(example) {
  return `<section class="worksheet"><h3>Editable first-step worksheet</h3><p>Record evidence, uncertainty, and whose judgement each answer expresses. Keep confidential details out of shared exports.</p>${example.worksheet.map((prompt, index) => `<label for="worksheet-${esc(example.id)}-${index}">${esc(prompt)}</label><textarea id="worksheet-${esc(example.id)}-${index}" data-method="${esc(example.id)}" data-prompt="${esc(prompt)}" rows="4" maxlength="50000"></textarea>`).join('')}</section>`;
}
function methodHtml(example) {
  const steps = example.steps.map((step, index) => `<li><h4>Step ${index + 1}</h4><p>${esc(step.action)}</p><p><strong>Worked output:</strong> ${esc(step.output)}</p></li>`).join('');
  const practice = example.practicePath ? `<p><a href="https://transduction.systems/systems-thinking/practice/${esc(example.practicePath)}">Continue with the existing practice activity</a>. Its ST0787 mapping supports learning and is not an accreditation decision.</p>` : '<p>No dedicated activity in the existing practice pack is claimed for this entry.</p>';
  return `<section class="method" id="method-${esc(example.id)}"><h2>${esc(example.title)}</h2><p class="kind">${esc(example.kind)}</p><h3>Situation</h3><p>${esc(example.situation)}</p><h3>Why use this route</h3><p>${esc(example.why)}</p><h3>What it cannot establish</h3><p>${esc(example.notFor)}</p><h3>People, evidence, and conditions required</h3>${list(example.requires)}<h3>Work through the example</h3><ol class="steps">${steps}</ol><h3>Example output</h3><p>${esc(example.exampleOutput)}</p><h3>Diagnostic questions</h3>${list(example.questions)}<h3>Pitfalls and limits</h3>${list(example.pitfalls)}<h3>Checks before using the result</h3>${list(example.checks)}<h3>Next step</h3><p>${esc(example.next)}</p>${worksheetHtml(example)}<h3>Practice and further reading</h3>${practice}<ul>${example.sourceKeys.map(key => `<li><a href="#source-${esc(key)}">${esc(sources[key].authors)}: ${esc(sources[key].title)}</a></li>`).join('')}</ul><p><a href="#choose">Return to the situation questions</a> · <a href="#method-index">All examples</a></p></section>`;
}

const concernOptions = Object.entries(concerns).map(([key, concern]) => `<option value="${esc(key)}">${esc(concern.label)}</option>`).join('');
const comparisonRows = Object.entries(concerns).map(([, concern]) => `<tr><th scope="row">${esc(concern.label)}</th><td>${concern.methods.map(methodLink).join('; ')}</td><td>${esc(concern.why)}</td></tr>`).join('');
const sourceKeys = [...new Set(examples.flatMap(example => example.sourceKeys))];
const contextRules = [
  'If affected interests may be excluded or cannot challenge the decision, begin with Critical Systems Heuristics. Examine the boundary before treating the purpose or success measure as settled.',
  'If a local process, design, or allocation inquiry has a disputed purpose, begin with purpose inquiry using Soft Systems Methodology. Preserve the different accounts rather than selecting an objective on their behalf.',
  'Withhold optimisation until an authorised objective, constraints, and fairness criteria are sufficiently agreed and the data can support the model. An optimum cannot settle those choices.',
  'If uncertainty is the concern and risks cannot be bounded, begin with problem structuring methods and evaluation. Do not run complexity probes until harm limits, stop rules, monitoring, resources, and authority to stop are established.',
  'For other inquiries with disputed purposes, declare whose purpose and criteria govern the work, preserve disagreement, and review whether a separate purpose inquiry is required.'
];
const officialStandardUrl = 'https://skillsengland.education.gov.uk/apprenticeships/st0787-v1-2';
const studyNote = 'This is an editorial study mapping to selected parts of ST0787 v1.2, checked against the official standard on 1 December 2026. It is not a competence assessment, accreditation, or endorsement. These short exercises do not cover every requirement of a knowledge or skill statement.';
const studyMapping = [
  'S2: justify the selected approach, its boundary, its affected interests, and its benefits and limits.',
  'S3: construct and challenge a model or worked output, retaining assumptions and examining possible consequences.',
  'S9: reflect on your choices, influence on the inquiry, and further learning needs.',
  'K1/K2: compare provenance, concepts, philosophical assumptions, applicability, and limits; distinguish a methodology, model, principle, and interpretive lens.'
];
const offlineContext = ['Conditions that change the starting route', ...contextRules.map(rule => `- ${rule}`), '', 'Study mapping to ST0787', officialStandardUrl, studyNote, ...studyMapping.map(row => `- ${row}`)].join('\n');
const headMode = publishMode
  ? '<meta name="robots" content="index,follow"><link rel="canonical" href="https://transduction.systems/systems-thinking/method-choice/">'
  : '<meta name="robots" content="noindex,nofollow"><meta name="tangle-export" content="offline">';
const html = `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Choose a systems practice route | The Necessary Tangle</title><meta name="description" content="Start with a situation, compare methods and conventional alternatives, and try a source-labelled worked example with an editable worksheet.">${headMode}<link rel="stylesheet" href="assets/style.css"></head>
<body><a class="skip" href="#main">Skip to content</a><header><p><a href="https://transduction.systems/">The Necessary Tangle</a></p><nav aria-label="Method choice navigation"><a href="#choose">Situation questions</a> <a href="#comparison">Compare routes</a> <a href="#method-index">Worked examples</a> <a href="#sources">Sources and rights</a> <a href="https://transduction.systems/systems-thinking/practice/">Existing practice pack</a></nav></header>
<main id="main"><h1>Choose a systems practice route</h1><p>Start with what you need to understand or decide. Compare a few defensible routes, perform one first step, and check what the result permits you to infer.</p><p>This situation aid extends the existing practice pack. It distinguishes models, methodologies, method families, principles, and ways of questioning. Their inclusion here does not make them interchangeable or turn an interpretive lens into a complete intervention method.</p><aside class="notice" aria-label="Editorial status"><p><strong>AI-assisted editorial candidate.</strong> All 17 examples use synthetic situations. These original exercises interpret the linked authors' work; they are not quotations, endorsements, or claims of Benjamin P Taylor's authorship. Human specialist review and a live practitioner acceptance test have not been recorded.</p><p>${publishMode ? 'Publication-mode build; deployment must still be verified separately.' : 'Staged candidate; this build requests no indexing and has no public canonical URL.'} Source records distinguish a checked bibliography or landing page from a primary passage actually read.</p></aside>
<section id="choose"><h2>Start with your situation</h2><p>The suggestions are starting hypotheses. A facilitator must decide whether the people, authority, and evidence needed for the proposed inquiry are present.</p><form id="choice-form"><label for="concern">What needs attention?</label><select id="concern" name="concern">${concernOptions}</select><label for="purpose">Is the purpose sufficiently agreed for this decision?</label><select id="purpose" name="purpose"><option value="yes">Yes</option><option value="no">No, or unknown</option></select><label for="excluded">Could affected interests be excluded or unable to challenge the decision?</label><select id="excluded" name="excluded"><option value="no">No identified exclusion</option><option value="yes">Yes, or unknown</option></select><label for="bounded">Is there a small, authorised, reversible change with manageable risks?</label><select id="bounded" name="bounded"><option value="yes">Yes</option><option value="no">No, or unknown</option></select><button type="submit">Compare starting routes</button></form><div id="recommendations" tabindex="-1" aria-live="polite"><p>Choose the situation and conditions, then compare the suggested routes. The table below is available without JavaScript.</p></div></section>
<section id="comparison"><h2>Compare starting routes</h2><p>These starting routes come from the same decision rules as the interactive aid. Apply the following conditions before using the base table. The reason is part of the recommendation.</p><h3>Conditions that change the starting route</h3>${list(contextRules)}<div class="table-wrap"><table><caption>Situation-led starting routes and their purposes, subject to the conditions above</caption><thead><tr><th scope="col">Situation</th><th scope="col">Starting route</th><th scope="col">Why it may help</th></tr></thead><tbody>${comparisonRows}</tbody></table></div><p>A conventional process test, evaluation design, or optimisation model may be sufficient when its question and assumptions fit. A named systems method is not a required badge.</p></section>
<section id="queue"><h2>Try the stock-and-flow calculation</h2><p>This accounting model assumes constant daily arrivals and completion capacity. Actual completions cannot exceed available cases. It does not calculate waiting times, staffing needs, or causal effects.</p><form id="queue-form"><label for="initial">Initial open cases</label><input id="initial" name="initial" type="number" min="0" max="1000000000" step="1" required value="120"><label for="arrivals">Arrivals per day</label><input id="arrivals" name="arrivals" type="number" min="0" max="1000000000" step="1" required value="25"><label for="capacity">Completion capacity per day</label><input id="capacity" name="capacity" type="number" min="0" max="1000000000" step="1" required value="20"><label for="days">Days</label><input id="days" name="days" type="number" min="1" max="365" step="1" required value="5"><button type="submit">Calculate the queue</button></form><div id="queue-result" tabindex="-1" aria-live="polite"><p>Text equivalent: 120 initial cases + 5 × 25 arrivals − 5 × 20 completions = 145 open cases. Daily closings are 125, 130, 135, 140, and 145. With fewer available cases, actual completions must be capped at that available stock.</p></div></section>
<section id="method-index"><h2>Worked examples</h2><p>Each example includes a defensible output, decision points, limits, and an editable worksheet. These are first inquiries; the relevant author's complete method may require further stages and skilled facilitation.</p><ul>${examples.map(example => `<li>${methodLink(example.id)} — ${esc(example.kind)}</li>`).join('')}</ul><p><button type="button" id="export-work">Export this attempt</button> <button type="button" id="print-work">Print this aid</button></p><p>The export saves your notes, situation choices, and queue inputs. Keep the file to resume later. Nothing is automatically saved or uploaded. Check the audience before sharing completed notes.</p><div class="import-controls"><label for="import-work">Open a saved attempt (.json, up to 5 MB)</label><input id="import-work" type="file" accept=".json,application/json"><p id="import-status" role="status" tabindex="-1">Choose a saved file to preview it. Your current notes stay in place until you apply it.</p><label class="check-label"><input id="replace-existing" type="checkbox"> Replace existing notes for matching prompts</label><label class="check-label"><input id="restore-context" type="checkbox" checked> Restore saved situation choices and queue inputs</label><button type="button" id="apply-import" disabled>Apply saved attempt</button><p>By default, imported notes fill empty fields and preserve existing notes. Replacement affects only matching prompts. Earlier worksheet exports can be reopened; they contain no saved situation or queue inputs.</p></div></section>
${examples.map(methodHtml).join('\n')}
<section id="study-mapping"><h2>Study mapping to ST0787</h2><p>${esc(studyNote)}</p><p><a href="${officialStandardUrl}">Official Systems thinking practitioner standard, ST0787 v1.2</a></p>${list(studyMapping)}</section>
<section id="sources"><h2>Sources, locators, and rights</h2><p>The source's availability does not confer republication rights. This candidate contains original paraphrase and synthetic exercises, links to the sources, and no copied book passages, third-party diagrams, or proprietary facilitator packs. A bibliographic check supports identity and reading routes; it does not certify every interpretive claim.</p>${sourceKeys.map(sourceHtml).join('\n')}</section>
<section id="downloads"><h2>Offline copies and corrections</h2><p>The page, stylesheet, and scripts are local files in this package; the exercises and text alternatives remain available offline. Links to the existing practice pack and external reading require a connection.</p><ul><li><a href="worksheets.txt" download>Blank worksheets as editable plain text</a></li><li><a href="library.txt" download>Complete text equivalent</a></li><li><a href="downloads/examples.json" download>Worked example data</a></li><li><a href="downloads/sources.json" download>Source and rights manifest</a></li><li><a href="downloads/decision-rules.json" download>Situation routing rules</a></li></ul><p><a href="https://github.com/antlerboy/the-necessary-tangle/issues/new">Report a correction through the existing issue system</a>. Include the method ID, disputed claim, source or counterexample, and proposed correction; leave private case details out.</p></section>
</main><footer><p>The Necessary Tangle — situation aid extending the practice pack. Editorial candidate updated 2 December 2026. ST0787 references in linked activities describe learning coverage, not accreditation or endorsement.</p></footer><a id="openUpdates" class="feedback-dot" href="https://github.com/antlerboy/the-necessary-tangle/issues/2" aria-label="Open updates"></a><script src="assets/method-choice.js" defer></script><script src="assets/worksheet-session.js" defer></script><script src="assets/app.js" defer></script></body></html>\n`;

const worksheetText = ['Method choice worksheets', 'AI-assisted editorial candidate. Synthetic examples; specialist/practitioner acceptance not recorded.', 'Record evidence, uncertainties, affected interests, and judgement holders. Check the audience before sharing completed responses.', '', ...examples.flatMap(example => [example.title, `Method ID: ${example.id}`, ...example.worksheet.flatMap(prompt => [`${prompt}:`, '', '']), ''])].join('\n');
const sourceText = key => {
  const source = sources[key];
  return [`${source.authors}. ${source.title}${source.year == null ? '' : ` (${source.year})`}.`, source.url, `Where to look: ${source.locator}`, `Conceptual distinction: ${source.distinction}`, `Rights: ${source.rights}`, `What was checked: ${source.status}`].join('\n');
};
const libraryText = ['Choose a systems practice route', 'AI-assisted editorial candidate dated 1 December 2026. All examples are synthetic. Human specialist review and live practitioner acceptance have not been recorded.', 'This situation aid extends the existing practice pack. Recommendations are inquiry hypotheses, not diagnoses or automated judgements.', '', 'Situation routes', ...Object.entries(concerns).map(([, concern]) => `${concern.label}: ${concern.methods.map(id => byId.get(id).title).join('; ')}. ${concern.why}`), '', 'Text equivalent of the queue example: initial stock 120 + arrivals 125 - actual completions 100 = closing stock 145. Daily closings 125, 130, 135, 140, 145. Actual completions cannot exceed available cases. No waiting-time or causal estimate follows.', '', ...examples.flatMap(example => [example.title, `Kind: ${example.kind}`, `Situation: ${example.situation}`, `Why use it: ${example.why}`, `What it cannot establish: ${example.notFor}`, 'Requires:', ...example.requires.map(row => `- ${row}`), 'Worked steps:', ...example.steps.flatMap((step, index) => [`${index + 1}. ${step.action}`, `Worked output: ${step.output}`]), `Example output: ${example.exampleOutput}`, 'Diagnostic questions:', ...example.questions.map(row => `- ${row}`), 'Pitfalls:', ...example.pitfalls.map(row => `- ${row}`), 'Checks:', ...example.checks.map(row => `- ${row}`), `Next: ${example.next}`, 'Worksheet:', ...example.worksheet.map(prompt => `${prompt}: ____________________`), ...(example.practicePath ? [`Existing practice activity: https://transduction.systems/systems-thinking/practice/${example.practicePath}`, 'Linked ST0787 coverage is not an accreditation decision.'] : []), ...example.sourceKeys.map(sourceText), '']), 'Corrections: https://github.com/antlerboy/the-necessary-tangle/issues/new', 'Provide the method ID, disputed claim, evidence, and proposed correction. Do not include private client details.', ''].join('\n');

fs.mkdirSync(path.join(publicDir, 'assets'), { recursive: true });
fs.mkdirSync(path.join(publicDir, 'downloads'), { recursive: true });
for (const [from, to] of [['assets/style.css', 'assets/style.css'], ['assets/app.js', 'assets/app.js'], ['lib/method-choice.js', 'assets/method-choice.js'], ['lib/worksheet-session.js', 'assets/worksheet-session.js']]) {
  fs.copyFileSync(path.join(root, from), path.join(publicDir, to));
}
const updatesCss = '\n/* Keep the existing quiet updates control and an accessible hit area. */\n#openUpdates{position:fixed;right:0;bottom:0;width:44px;height:44px;z-index:10;display:block;background:transparent;border:0;border-radius:0;}\n#openUpdates::after{content:"";position:absolute;right:12px;bottom:12px;width:5px;height:5px;border-radius:50%;background:currentColor;}\n#openUpdates:focus-visible{outline:2px solid currentColor;outline-offset:-3px;}\ntextarea{display:block;width:100%;box-sizing:border-box;}\n.table-wrap{max-width:100%;overflow-x:auto;}\n@media print{#openUpdates{display:none;}}\n';
fs.appendFileSync(path.join(publicDir, 'assets/style.css'), updatesCss);
fs.writeFileSync(path.join(publicDir, 'index.html'), html, 'utf8');
fs.writeFileSync(path.join(publicDir, 'worksheets.txt'), worksheetText, 'utf8');
fs.writeFileSync(path.join(publicDir, 'library.txt'), libraryText.replace('Situation routes\n', offlineContext + '\n\nSituation routes\n'), 'utf8');
fs.writeFileSync(path.join(publicDir, 'downloads/examples.json'), JSON.stringify(examples, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(publicDir, 'downloads/sources.json'), JSON.stringify(sources, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(publicDir, 'downloads/decision-rules.json'), JSON.stringify(concerns, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ status: 'built', mode: publishMode ? 'publication' : 'staging', examples: examples.length, sources: sourceKeys.length, concerns: Object.keys(concerns).length, entry: path.join(publicDir, 'index.html') }));
