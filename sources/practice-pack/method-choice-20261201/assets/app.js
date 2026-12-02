'use strict';
const choiceForm = document.querySelector('#choice-form');
choiceForm.addEventListener('submit', event => {
  event.preventDefault();
  const result = document.querySelector('#recommendations');
  try {
    const values = new FormData(choiceForm);
    const selected = MethodChoice.choose({concern: values.get('concern'), purposeAgreed: values.get('purpose') === 'yes', excluded: values.get('excluded') === 'yes', bounded: values.get('bounded') === 'yes'});
    result.replaceChildren();
    const heading = document.createElement('h3'); heading.textContent = 'A starting route'; result.append(heading);
    const list = document.createElement('ol');
    selected.methods.forEach(id => {
      const item = document.createElement('li'); const link = document.createElement('a');
      link.href = '#method-' + id; link.textContent = document.querySelector('#method-' + id + ' h2').textContent;
      item.append(link); list.append(item);
    });
    result.append(list);
    [...selected.reasons, selected.limit].forEach(reason => { const p = document.createElement('p'); p.textContent = reason; result.append(p); });
    result.focus();
  } catch (error) { result.textContent = error.message; result.focus(); }
});
document.querySelector('#queue-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget; const output = document.querySelector('#queue-result');
  try {
    const value = new FormData(form);
    const result = MethodChoice.queue(Object.fromEntries(value.entries()));
    output.replaceChildren();
    const summary = document.createElement('p'); summary.textContent = 'Closing backlog: ' + result.final + ' cases. Completed: ' + result.completed + ' cases. These are model results under constant inputs.'; output.append(summary);
    const table = document.createElement('table'); const caption = document.createElement('caption'); caption.textContent = 'Daily case balance'; table.append(caption);
    const head = document.createElement('thead'); const hr = document.createElement('tr');
    ['Day', 'Opening', 'Arrivals', 'Completed', 'Closing', 'Unused capacity'].forEach(label => {const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; hr.append(th);}); head.append(hr); table.append(head);
    const body = document.createElement('tbody');
    result.rows.forEach(row => {const tr = document.createElement('tr'); Object.values(row).forEach(value => {const td = document.createElement('td'); td.textContent = String(value); tr.append(td);}); body.append(tr);}); table.append(body);
    const wrap = document.createElement('div'); wrap.className = 'table-scroll'; wrap.tabIndex = 0; wrap.setAttribute('aria-label', 'Daily balances, scroll horizontally if needed'); wrap.append(table); output.append(wrap); output.focus();
  } catch (error) { output.textContent = error.message; output.focus(); }
});
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const sessionFields = [...document.querySelectorAll('textarea')];
const sessionSpec = () => ({
  fields: sessionFields.map(field => ({method: field.dataset.method, prompt: field.dataset.prompt})),
  concerns: Object.keys(MethodChoice.concerns),
  validateQueue: MethodChoice.queue
});
const importFile = document.querySelector('#import-work');
const importStatus = document.querySelector('#import-status');
const applyImport = document.querySelector('#apply-import');
const replaceExisting = document.querySelector('#replace-existing');
const restoreContext = document.querySelector('#restore-context');
let pendingAttempt = null;
let readSequence = 0;
function status(message) { importStatus.textContent = message; }
function currentResponses() {
  return sessionFields.map(field => ({method: field.dataset.method, prompt: field.dataset.prompt, response: field.value}));
}
function responseField(row) {
  return sessionFields.find(field => field.dataset.method === row.method && field.dataset.prompt === row.prompt);
}
document.querySelector('#export-work').addEventListener('click', () => {
  try {
    const text = WorksheetSession.serialise({
      schema: 'tangle-method-choice-worksheet', version: '0.02',
      choice: Object.fromEntries(new FormData(choiceForm).entries()),
      queue: Object.fromEntries(new FormData(document.querySelector('#queue-form')).entries()),
      responses: currentResponses()
    }, sessionSpec());
    if (new Blob([text]).size > 5 * 1024 * 1024) throw new Error('This attempt exceeds 5 MB. Shorten the notes before exporting.');
    download('method-choice-worksheet.json', text, 'application/json');
    status('Export created. Keep the downloaded JSON file to restore these notes, situation choices, and queue inputs later.');
  } catch (error) { status('Cannot export: ' + error.message); importStatus.focus(); }
});
importFile.addEventListener('change', async () => {
  const sequence = ++readSequence;
  pendingAttempt = null; applyImport.disabled = true; replaceExisting.checked = false;
  const file = importFile.files[0];
  if (!file) { status('No file selected. Current notes are unchanged.'); return; }
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Choose a file no larger than 5 MB.');
    const text = await file.text();
    if (sequence !== readSequence) return;
    const imported = WorksheetSession.parse(text, sessionSpec());
    const conflicts = imported.responses.filter(row => responseField(row).value !== '' && responseField(row).value !== row.response).length;
    const notes = imported.responses.filter(row => row.response !== '').length;
    pendingAttempt = imported;
    restoreContext.disabled = imported.legacy; restoreContext.checked = !imported.legacy;
    const context = imported.legacy ? 'Earlier worksheet format: no situation or queue inputs are stored; your current inputs will stay in place.' :
      'Saved situation: ' + MethodChoice.concerns[imported.choice.concern].label + '. Saved situation choices and queue inputs will be restored unless you untick that option.';
    status('Validated ' + imported.responses.length + ' matching fields, including ' + notes + ' non-empty notes. ' + conflicts + ' existing fields differ and will be preserved unless replacement is selected. ' + context + ' No changes have been applied.');
    applyImport.disabled = false;
  } catch (error) {
    if (sequence !== readSequence) return;
    pendingAttempt = null; restoreContext.disabled = true; restoreContext.checked = false;
    status('File not loaded: ' + error.message + ' Current notes and inputs are unchanged.');
  }
});
applyImport.addEventListener('click', () => {
  if (!pendingAttempt) return;
  let applied = 0, preserved = 0;
  const imported = pendingAttempt;
  imported.responses.forEach(row => {
    const field = responseField(row);
    if (field.value === '' || field.value === row.response || replaceExisting.checked) { field.value = row.response; applied++; }
    else preserved++;
  });
  if (!imported.legacy && restoreContext.checked) {
    Object.entries(imported.choice).forEach(([name, value]) => { choiceForm.elements.namedItem(name).value = value; });
    const queueForm = document.querySelector('#queue-form');
    Object.entries(imported.queue).forEach(([name, value]) => { queueForm.elements.namedItem(name).value = value; });
    choiceForm.requestSubmit(); queueForm.requestSubmit();
  }
  pendingAttempt = null; applyImport.disabled = true; importFile.value = '';
  status('Applied ' + applied + ' matching fields; preserved ' + preserved + ' existing fields. Fields absent from the saved file were kept. Export again to keep this combined attempt.');
  importStatus.focus();
});
function preparePrint() {
  sessionFields.forEach(field => {
    let mirror = document.querySelector('[data-print-for="' + field.id + '"]');
    if (!mirror) { mirror = document.createElement('div'); mirror.className = 'print-response'; mirror.dataset.printFor = field.id; field.insertAdjacentElement('afterend', mirror); }
    mirror.textContent = field.value;
    mirror.classList.toggle('print-long', field.value.length > 500 || field.value.split('\n').length > 8);
  });
  document.body.classList.add('print-ready');
}
window.addEventListener('beforeprint', preparePrint);
window.addEventListener('afterprint', () => document.body.classList.remove('print-ready'));
document.querySelector('#print-work').addEventListener('click', () => { preparePrint(); window.print(); });
