'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { simulate, behaviour } = require('../sources/modelling-depth-46/loop-model.js');
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) <= 1e-10 * Math.max(1, Math.abs(expected)), `${actual} differs from ${expected}`);
// Ashby's source example contracts despite both immediate effects being positive.
const ashby = simulate({ a: 0.5, b: 0.5 });
assert.deepEqual(ashby.rows.slice(0, 3), [{ step: 0, x: 8, y: 3 }, { step: 1, x: 1.5, y: 4 }, { step: 2, x: 2, y: 0.75 }]);
close(ashby.rows[12].x, 8 / 4096);
close(ashby.rows[12].y, 3 / 4096);
assert.equal(behaviour(0.5, 0.5), 'shrink every two steps');
// Check against the independent two-step closed form, including unequal link gains.
let cases = 0;
for (const a of [0, 0.1, 0.5, 1, 1.2, 1.5, 1.8]) {
  for (const b of [0, 0.1, 0.5, 1, 1.2, 1.8]) {
    const result = simulate({ a, b, steps: 24 });
    for (let k = 0; k <= 12; k++) {
      close(result.rows[2 * k].x, 8 * (a * b) ** k);
      close(result.rows[2 * k].y, 3 * (a * b) ** k);
    }
    assert.ok(result.rows.every(row => Number.isFinite(row.x) && Number.isFinite(row.y)));
    cases++;
  }
}
assert.deepEqual(simulate({ a: 1, b: 1, steps: 2 }).rows[2], { step: 2, x: 8, y: 3 });
assert.equal(behaviour(1, 1), 'repeat every two steps');
assert.equal(behaviour(1.2, 1.2), 'grow every two steps');
assert.equal(behaviour(1.5, 0.5), 'shrink every two steps');
assert.ok(simulate({ a: 1.2, b: 1.2 }).rows[12].x > 8);
for (const bad of [NaN, Infinity, -0.1, 1.9]) {
  assert.throws(() => simulate({ a: bad, b: 0.5 }), RangeError);
}
for (const bad of [-1, 2.5, 25]) {
  assert.throws(() => simulate({ a: 0.5, b: 0.5, steps: bad }), RangeError);
}
const out = path.resolve(__dirname, '../validation/modelling-depth-46');
fs.mkdirSync(out, { recursive: true });
const report = { status: 'passed', source_counterexample: 'two positive links, contracting trajectory', closed_form_parameter_cases: cases, two_step_identity: 'x(2k)=x(0)*(a*b)^k; same for y', finite_domain_checks: true, empirical_claims: false };
fs.writeFileSync(path.join(out, 'model.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
