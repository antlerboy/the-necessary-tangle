'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const sessions = require('../lib/worksheet-session.js');
const methods = require('../lib/method-choice.js');
const spec = {
  fields: [{method: 'ssm', prompt: 'Whose purpose?'}, {method: 'system-dynamics', prompt: 'What accumulates?'}],
  concerns: Object.keys(methods.concerns),
  validateQueue: methods.queue
};
function current() {
  return {
    schema: 'tangle-method-choice-worksheet', version: '0.02',
    choice: {concern: 'allocation', purpose: 'no', excluded: 'yes', bounded: 'yes'},
    queue: {initial: '40', arrivals: 12, capacity: '15', days: 5},
    responses: [
      {method: 'ssm', prompt: 'Whose purpose?', response: 'Residents disagree about access.'},
      {method: 'system-dynamics', prompt: 'What accumulates?', response: 'Unfinished applications.'}
    ]
  };
}
function parse(document, customSpec = spec) { return sessions.parse(JSON.stringify(document), customSpec); }

test('new sessions round-trip all choice, queue, and note values without changing input', () => {
  const input = current();
  const before = structuredClone(input);
  const text = sessions.serialise(input, spec);
  assert.deepEqual(JSON.parse(text), input);
  const imported = sessions.parse(text, spec);
  assert.deepEqual(imported, {version: '0.02', legacy: false, choice: input.choice, queue: input.queue, responses: input.responses});
  assert.equal(sessions.serialise(imported, spec), text);
  assert.deepEqual(input, before);
  imported.choice.concern = 'local';
  imported.responses[0].response = 'Edited';
  assert.deepEqual(input, before, 'result must not retain input object references');
});

test('legacy 0.01 imports retain notes and report missing context explicitly', () => {
  const responses = current().responses;
  const result = parse({version: '0.01', responses});
  assert.deepEqual(result, {version: '0.01', legacy: true, choice: null, queue: null, responses});
  assert.throws(() => sessions.serialise(result, spec), /current worksheet state/);
  assert.deepEqual(parse({version: '0.01', responses: []}).responses, []);
});

test('blank and partial attempts are portable without inventing omitted notes', () => {
  const state = current();
  state.responses = [];
  assert.deepEqual(parse(state).responses, []);
  state.responses = [{...current().responses[0], response: ''}];
  assert.deepEqual(parse(state).responses, state.responses);
});

test('unknown and duplicate method/prompt pairs fail for both formats', () => {
  for (const version of ['0.01', '0.02']) {
    const base = version === '0.01' ? {version, responses: current().responses} : current();
    for (const response of [
      {...base.responses[0], method: 'unknown'},
      {...base.responses[0], prompt: 'Unknown prompt'},
      {...base.responses[0], method: 'system-dynamics'}
    ]) assert.throws(() => parse({...base, responses: [response]}), /unknown worksheet prompt/);
    assert.throws(() => parse({...base, responses: [base.responses[0], base.responses[0]]}), /more than one response/);
  }
});

test('response values and records are strict and every note is bounded', () => {
  for (const value of [null, false, 7, {}, []]) {
    assert.throws(() => parse({...current(), responses: [{...current().responses[0], response: value}]}), /notes must be text/);
  }
  for (const item of [null, [], 'note', {method: 'ssm', prompt: 'Whose purpose?'}, {...current().responses[0], extra: 'value'}]) {
    assert.throws(() => parse({...current(), responses: [item]}));
  }
  for (const field of ['method', 'prompt']) {
    assert.throws(() => parse({...current(), responses: [{...current().responses[0], [field]: 4}]}), /identifiers must be text/);
  }
  const max = {...current(), responses: [{...current().responses[0], response: 'x'.repeat(50000)}]};
  assert.equal(parse(max).responses[0].response.length, 50000);
  max.responses[0].response += 'x';
  assert.throws(() => parse(max), /50,000/);
  assert.throws(() => parse({...current(), responses: {}}), /must be a list/);
});

test('invalid choice context fails before any attempt can be returned', () => {
  for (const value of [null, [], 'choice', {...current().choice, concern: 'unknown'}, {...current().choice, concern: '__proto__'}]) {
    assert.throws(() => parse({...current(), choice: value}));
  }
  for (const field of ['purpose', 'excluded', 'bounded']) {
    for (const value of [true, false, 1, 'YES', '', null]) {
      assert.throws(() => parse({...current(), choice: {...current().choice, [field]: value}}), /must be yes or no/);
    }
  }
  const missing = current();
  delete missing.choice.purpose;
  assert.throws(() => parse(missing), /missing a required field/);
  assert.throws(() => parse({...current(), choice: {...current().choice, other: 'yes'}}), /unsupported field/);
});

test('queue state requires whole numbers and applies the actual queue validator bounds', () => {
  for (const field of ['initial', 'arrivals', 'capacity', 'days']) {
    for (const value of [null, true, '', ' ', '-1', '1.5', '1e2', -1, 1.5, [], {}, Infinity, NaN]) {
      assert.throws(() => sessions.validate({...current(), queue: {...current().queue, [field]: value}}, spec), undefined, field + ': ' + String(value));
    }
  }
  for (const days of [0, 366, '0', '366']) {
    assert.throws(() => parse({...current(), queue: {...current().queue, days}}), /Queue:/);
  }
  assert.throws(() => parse({...current(), queue: {...current().queue, arrivals: 1000000001}}), /Queue:/);
  assert.equal(parse({...current(), queue: {...current().queue, days: 365}}).queue.days, 365);
  assert.throws(() => parse({...current(), queue: {...current().queue, initial: '9'.repeat(400)}}), /finite/);
  assert.throws(() => parse({...current(), queue: null}));
  const missing = current();
  delete missing.queue.capacity;
  assert.throws(() => parse(missing), /missing a required field/);
});

test('malformed, non-object, missing-context, extra-field, and unsupported documents fail', () => {
  for (const text of ['', '{', 'undefined', 'null', '[]', 'true', '42', '"document"']) assert.throws(() => sessions.parse(text, spec));
  for (const input of [null, undefined, {}, [], 42]) assert.throws(() => sessions.parse(input, spec), /must be text/);
  for (const version of [undefined, '0.03', 0.02, null]) assert.throws(() => parse({...current(), version}), /Unsupported worksheet version/);
  assert.throws(() => parse({...current(), schema: 'other'}), /Unsupported worksheet schema/);
  assert.throws(() => parse({...current(), unexpected: true}), /unsupported field/);
  const missing = current();
  delete missing.queue;
  assert.throws(() => parse(missing), /missing a required field/);
  assert.throws(() => parse({version: '0.01', responses: [], choice: current().choice}), /unsupported field/);
});

test('malicious note content remains exactly inert text in both formats and browser use', () => {
  const payload = '<img src=x onerror="globalThis.pwned=true"><script>globalThis.pwned=true</script>';
  const state = current();
  state.responses[0].response = payload;
  assert.equal(parse(state).responses[0].response, payload);
  assert.equal(parse({version: '0.01', responses: state.responses}).responses[0].response, payload);
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../lib/worksheet-session.js'), 'utf8'), sandbox);
  assert.equal(typeof sandbox.WorksheetSession.parse, 'function');
  const imported = sandbox.WorksheetSession.parse(JSON.stringify(state), spec);
  assert.equal(imported.responses[0].response, payload);
  assert.equal(sandbox.pwned, undefined);
  assert.equal(globalThis.pwned, undefined);
});

test('a bad final note or queue rejects the whole state without changing its input', () => {
  const state = current();
  state.responses[1].response = false;
  const before = structuredClone(state);
  assert.throws(() => sessions.serialise(state, spec));
  assert.deepEqual(state, before);
  assert.throws(() => parse({...current(), queue: {...current().queue, days: 0}}));
  assert.throws(() => sessions.serialise({...current(), version: '0.01'}, spec));
});

test('the library rejects documents over 5 MiB code units and oversized serialised attempts', () => {
  assert.throws(() => sessions.parse(' '.repeat(5 * 1024 * 1024 + 1), spec), /5 MiB/);
  const fields = Array.from({length: 110}, (_, index) => ({method: 'ssm', prompt: 'Prompt ' + index}));
  const largeSpec = {...spec, fields};
  const state = {...current(), responses: fields.map(field => ({...field, response: 'x'.repeat(50000)}))};
  assert.throws(() => sessions.serialise(state, largeSpec), /5 MiB/);
});

test('invalid specifications are rejected rather than weakening prompt validation', () => {
  for (const broken of [null, {}, {...spec, validateQueue: null}, {...spec, fields: [spec.fields[0], spec.fields[0]]}, {...spec, concerns: ['local', 'local']}, {...spec, concerns: [1]}]) {
    assert.throws(() => parse(current(), broken));
  }
});
