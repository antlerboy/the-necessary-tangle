'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {concerns, choose, queue} = require('../lib/method-choice.js');

const context = {purposeAgreed: true, excluded: false, bounded: true};
const validIds = new Set([
  'process-improvement', 'ssm', 'psms', 'csh', 'churchman', 'vsm',
  'system-dynamics', 'variety', 'complexity-probes', 'triz', 'meadows',
  'oshry', 'bateson', 'second-order', 'ackoff', 'evaluation', 'optimisation'
]);
const expectedConcerns = [
  'local', 'perspectives', 'boundary', 'viability', 'accumulation', 'variety',
  'uncertain', 'contradiction', 'resistance', 'interaction', 'observer',
  'design', 'evaluation', 'allocation'
];

test('every situation and context returns valid, distinct choices with at most three methods', () => {
  assert.deepEqual(Object.keys(concerns), expectedConcerns);
  for (const concern of expectedConcerns) {
    for (const purposeAgreed of [false, true]) {
      for (const excluded of [false, true]) {
        for (const bounded of [false, true]) {
          const result = choose({concern, purposeAgreed, excluded, bounded});
          const caseName = JSON.stringify({concern, purposeAgreed, excluded, bounded});
          assert.ok(result.methods.length >= 1 && result.methods.length <= 3, caseName);
          assert.equal(new Set(result.methods).size, result.methods.length, caseName);
          assert.ok(result.methods.every(id => validIds.has(id)), caseName);
          assert.ok(result.reasons.length > 0 && result.reasons.every(x => typeof x === 'string' && x.length), caseName);
          assert.match(result.limit, /does not diagnose/);
        }
      }
    }
  }
});

test('contested local, allocation, and design situations begin with purpose inquiry', () => {
  for (const concern of ['local', 'allocation', 'design']) {
    assert.equal(choose({...context, concern, purposeAgreed: false}).methods[0], 'ssm');
    const withExclusions = choose({...context, concern, purposeAgreed: false, excluded: true});
    assert.deepEqual(withExclusions.methods.slice(0, 2), ['csh', 'ssm']);
  }
});

test('disputed allocation withholds optimisation until its criteria are agreed', () => {
  for (const bounded of [false, true]) {
    const disputed = choose({...context, concern: 'allocation', purposeAgreed: false, bounded});
    assert.deepEqual(disputed.methods, ['ssm', 'psms']);
    assert.ok(!disputed.methods.includes('optimisation'));
    assert.ok(disputed.reasons.some(reason => /Defer optimisation until the objective, constraints, and fairness criteria are agreed/.test(reason)));
    const withExclusions = choose({...context, concern: 'allocation', purposeAgreed: false, excluded: true, bounded});
    assert.deepEqual(withExclusions.methods, ['csh', 'ssm', 'psms']);
    assert.ok(!withExclusions.methods.includes('optimisation'));
  }
  assert.ok(choose({...context, concern: 'allocation'}).methods.includes('optimisation'));
});

test('exclusions put boundary critique first for every situation', () => {
  for (const concern of expectedConcerns) {
    assert.equal(choose({...context, concern, excluded: true}).methods[0], 'csh');
  }
});

test('unbounded uncertainty withholds probes and names the missing safeguards', () => {
  for (const excluded of [false, true]) {
    const result = choose({...context, concern: 'uncertain', bounded: false, excluded});
    assert.ok(!result.methods.includes('complexity-probes'));
    assert.ok(result.methods.includes('evaluation'));
    assert.ok(result.reasons.some(reason => reason.includes('Do not run a probe yet')));
  }
});

test('other contested purposes remain visible and the TRIZ route distinguishes values', () => {
  for (const concern of expectedConcerns.filter(x => !['local', 'allocation', 'design'].includes(x))) {
    const result = choose({...context, concern, purposeAgreed: false});
    assert.ok(result.reasons.some(reason => /Declare the purpose/.test(reason)), concern);
    assert.ok(result.reasons.some(reason => /does not establish consensus/.test(reason)), concern);
  }
  assert.ok(choose({...context, concern: 'contradiction'}).reasons.some(reason => /values is not automatically a technical contradiction/.test(reason)));
});

test('missing, inherited, and invalid situations or context are rejected', () => {
  for (const input of [undefined, null, {}, {concern: 'missing'}, {concern: 'toString'}]) {
    assert.throws(() => choose(input), /Choose a situation/);
  }
  for (const field of ['purposeAgreed', 'excluded', 'bounded']) {
    for (const value of [undefined, null, '', 'true', 0, 1, [], {}]) {
      assert.throws(() => choose({...context, concern: 'local', [field]: value}), /Answer each context question/);
    }
  }
});

test('the published backlog example closes at 25 after completing 75', () => {
  const result = queue({initial: 40, arrivals: 12, capacity: 15, days: 5});
  assert.equal(result.final, 25);
  assert.equal(result.completed, 75);
  assert.deepEqual(result.rows.map(row => row.closing), [37, 34, 31, 28, 25]);
});

test('an emptied queue cannot create completions and exposes unused capacity', () => {
  const result = queue({initial: 3, arrivals: 2, capacity: 10, days: 2});
  assert.equal(result.final, 0);
  assert.equal(result.completed, 7);
  assert.deepEqual(result.rows.map(row => row.completed), [5, 2]);
  assert.deepEqual(result.rows.map(row => row.unused), [5, 8]);
  assert.equal(queue({initial: 0, arrivals: 0, capacity: 0, days: 1}).final, 0);
});

test('zero capacity retains all arrivals', () => {
  const result = queue({initial: 20, arrivals: 3, capacity: 0, days: 4});
  assert.equal(result.final, 32);
  assert.equal(result.completed, 0);
});

test('queue rejects missing inputs, blanks, non-finite, negative, and excessive values', () => {
  for (const input of [undefined, null, [], 'input']) {
    assert.throws(() => queue(input), /Enter the backlog/);
  }
  const valid = {initial: 40, arrivals: 12, capacity: 15, days: 5};
  for (const field of ['initial', 'arrivals', 'capacity']) {
    for (const value of [undefined, null, '', '  ', NaN, Infinity, -Infinity, -1, 1000000001, true, [], {}]) {
      assert.throws(() => queue({...valid, [field]: value}), undefined, field + ': ' + String(value));
    }
  }
  for (const days of [undefined, null, '', ' ', NaN, Infinity, -1, 0, 0.5, 366]) {
    assert.throws(() => queue({...valid, days}));
  }
  assert.equal(queue({...valid, days: 365}).rows.length, 365);
  assert.equal(queue({initial: '40', arrivals: '12', capacity: '15', days: '5'}).final, 25);
});

function close(actual, expected, scale = 1) {
  assert.ok(Math.abs(actual - expected) <= 1e-9 * Math.max(scale, Math.abs(expected)), `${actual} != ${expected}`);
}

test('stocks and capacity are conserved across varied cases, including decimal rates and maximum horizon', () => {
  for (const input of [
    {initial: 40, arrivals: 12, capacity: 15, days: 5},
    {initial: 0, arrivals: 9, capacity: 3, days: 365},
    {initial: 0.3, arrivals: 0.1, capacity: 0.2, days: 5},
    {initial: 1000000000, arrivals: 1000000000, capacity: 0, days: 365}
  ]) {
    const result = queue(input);
    let prior = input.initial;
    for (const row of result.rows) {
      close(row.opening, prior);
      close(row.opening + row.arrivals, row.completed + row.closing);
      close(row.completed + row.unused, input.capacity);
      assert.ok(row.closing >= 0 && row.completed >= 0 && row.unused >= 0);
      prior = row.closing;
    }
    close(input.initial + input.arrivals * input.days, result.completed + result.final);
  }
  const decimal = queue({initial: 0.3, arrivals: 0.1, capacity: 0.2, days: 5});
  close(decimal.final, 0);
  close(decimal.completed, 0.8);
});
