'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const {percentage, compareJourney, analyseCohort, analyseProcess, analyseProbes, reproduce, loadFixture} = require('./reproduce-decisions.cjs');
const fixture = loadFixture();
const source = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'examples.json'), 'utf8'));
const clone = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, actual + ' differs from ' + expected);

test('fixture remains a synthetic editorial candidate tied to the existing three examples', () => {
  assert.equal(fixture.synthetic, true);
  assert.equal(fixture.editorialStatus, 'candidate');
  assert.equal(fixture.sourceFile, 'data/examples.json');
  assert.deepEqual([fixture.ssm.methodId, fixture.processImprovement.methodId, fixture.probes.methodId], ['ssm', 'process-improvement', 'complexity-probes']);
  assert.equal(source.length, 17);
  assert.equal(new Set(source.map(entry => entry.id)).size, 17);
  const unlabelled = clone(fixture);
  unlabelled.synthetic = false;
  assert.throws(() => reproduce(unlabelled), /synthetic editorial candidate/);
});

test('SSM timing reproduces a missed departure and a conditional trial, with a slower-walker counterexample', () => {
  const result = reproduce(fixture).ssm;
  assert.equal(result.existing.arrival, '20:18');
  assert.equal(result.existing.nominalMarginMinutes, -8);
  assert.equal(result.trial.nominalMarginMinutes, 7);
  assert.equal(result.slowerWalkingSensitivity.arrival, '20:30');
  assert.equal(result.slowerWalkingSensitivity.nominalMarginMinutes, -5);
  assert.equal(result.optimumEstablished, false);
  assert.equal(result.accessEstablished, false);
  assert.match(result.limit, /neither an optimum nor proof/);
});

test('SSM fixture and worked prose agree on source times and on the conditional status of the departure', () => {
  const entry = source.find(item => item.id === fixture.ssm.methodId);
  assert.ok(entry.situation.includes('departure is ' + fixture.ssm.existingDeparture));
  assert.ok(entry.situation.includes('visiting ends at ' + fixture.ssm.visitingEnds));
  assert.ok(entry.situation.includes('walk takes ' + fixture.ssm.walkMinutes + ' minutes'));
  assert.ok(entry.steps[3].output.includes('A ' + fixture.ssm.trialDeparture + ' trial'));
  assert.ok(entry.steps[3].output.includes('arrival at ' + reproduce(fixture).ssm.existing.arrival));
  assert.match(entry.steps[3].output, /seven minutes/);
  assert.match(entry.exampleOutput, /not an agreed optimum or proof/);
  assert.equal(fixture.ssm.sensitivity.walkMinutes, 30);
  assert.match(fixture.ssm.sensitivity.status, /hypothetical/);
});

test('clock input rejects invalid times and walking durations, and does not infer a next-day departure', () => {
  const input = {visitingEnds:'20:00',walkMinutes:18,departure:'20:25'};
  for (const invalid of ['24:00', '20:60', '8:00', '', null]) assert.throws(() => compareJourney({...input,visitingEnds:invalid}), /24-hour/);
  for (const invalid of [-1, 1.5, NaN, Infinity, '18']) assert.throws(() => compareJourney({...input,walkMinutes:invalid}), /whole number/);
  const overnight = {visitingEnds:'23:50',walkMinutes:20,departure:'00:15'};
  assert.equal(compareJourney(overnight).arrivalDayOffset, 1);
  assert.equal(compareJourney(overnight).nominalMarginMinutes, -1435);
  assert.equal(compareJourney({...overnight,departureDayOffset:1}).nominalMarginMinutes, 5);
});

test('process calculation uses submitted requests for returns and all starts for abandonment', () => {
  const result = analyseProcess(fixture.processImprovement);
  assert.equal(result.baseline.returnedPercentOfSubmitted, 30);
  assert.equal(result.test.returnedPercentOfSubmitted, 7.5);
  near(result.baseline.abandonedPercentOfStarts, 1000 / 210);
  near(result.test.abandonedPercentOfStarts, 2500 / 225);
  assert.equal(result.changes.returnedPercentagePoints, -22.5);
  near(result.changes.abandonedPercentagePoints, 2500 / 225 - 1000 / 210);
  assert.equal(result.changes.helpMinutes, 100);
  assert.equal(result.recordedDecision, 'adapt');
  assert.equal(result.withholdWiderAdoption, true);
  assert.equal(result.causalEffectEstablished, false);
});

test('process fixture reconciles with the exact labelled cohorts and balancing results in the prose', () => {
  const entry = source.find(item => item.id === fixture.processImprovement.methodId);
  const output = entry.steps[2].output;
  const baseline = fixture.processImprovement.baseline;
  const after = fixture.processImprovement.test;
  assert.ok(output.includes('Baseline: ' + baseline.starts + ' unique request starts, ' + baseline.submitted + ' submitted, ' + baseline.returned + ' returned for a missing code, ' + baseline.abandoned + ' abandoned, and ' + baseline.helpMinutes + ' staff-minutes'));
  assert.ok(output.includes('Test: ' + after.starts + ' unique request starts, ' + after.submitted + ' submitted, ' + after.returned + ' returned for a missing code, ' + after.abandoned + ' abandoned, and ' + after.helpMinutes + ' staff-minutes'));
  assert.match(output, /within seven days/);
  assert.match(entry.steps[3].output, /Decision: adapt, rather than adopt/);
  const result = analyseProcess(fixture.processImprovement);
  assert.ok(entry.exampleOutput.includes(result.baseline.abandonedPercentOfStarts.toFixed(1) + '%'));
  assert.ok(entry.exampleOutput.includes(result.test.abandonedPercentOfStarts.toFixed(1) + '%'));
  assert.ok(entry.exampleOutput.includes('time rises by ' + result.changes.helpMinutes + ' minutes'));
});

test('zero opportunities produce null rates and null rate changes, never a fabricated zero-percent performance', () => {
  assert.equal(percentage(0, 0), null);
  assert.throws(() => percentage(1, 0), /exceed/);
  const empty = {starts:0,submitted:0,returned:0,abandoned:0,helpMinutes:0};
  const result = analyseCohort(empty);
  assert.equal(result.returnedPercentOfSubmitted, null);
  assert.equal(result.abandonedPercentOfStarts, null);
  const processCase = {...fixture.processImprovement,baseline:empty};
  assert.equal(analyseProcess(processCase).changes.returnedPercentagePoints, null);
  assert.equal(analyseProcess(processCase).changes.abandonedPercentagePoints, null);
});

test('inconsistent cohorts, invalid denominators, and a changed adoption decision are rejected', () => {
  const cohort = fixture.processImprovement.baseline;
  assert.throws(() => analyseCohort({...cohort,starts:211}), /reconcile/);
  assert.throws(() => analyseCohort({...cohort,returned:201}), /exceed/);
  for (const invalid of [-1, 0.5, NaN, Infinity, '210', null]) assert.throws(() => analyseCohort({...cohort,starts:invalid}), /whole number/);
  assert.throws(() => analyseCohort({...cohort,helpMinutes:-1}), /finite and non-negative/);
  assert.throws(() => analyseProcess({...fixture.processImprovement,followUpDays:1}), /seven-day/);
  assert.throws(() => analyseProcess({...fixture.processImprovement,recordedDecision:'adopt'}), /recorded fictional decision/);
});

test('probe report preserves six planned slots, a cancelled session, and heterogeneous attendance meanings', () => {
  const result = analyseProbes(fixture.probes);
  assert.equal(result.plannedSessionSlots, 6);
  assert.equal(result.initiatedSessions, 5);
  assert.equal(result.observedSessions, 4);
  assert.equal(result.cancelledSessions, 1);
  assert.deepEqual(result.records.map(record => record.costGBP), [90,120,35]);
  assert.deepEqual(result.records[0].comparableAttendanceTotal, {metric:'visits',count:6});
  assert.deepEqual(result.records[1].attendance.map(item => [item.metric,item.count]), [['first_time_users',9],['visits',7]]);
  assert.equal(result.records[1].comparableAttendanceTotal, null);
  assert.equal(result.records[1].uniquePeopleAcrossSessions, null);
  assert.deepEqual(result.records[2].comparableAttendanceTotal, {metric:'arrivals',count:3});
  assert.equal(result.records[2].completedAdviceVisits, 0);
  assert.equal(result.records[2].withholdRestart, true);
  assert.equal(result.portfolioAttendanceTotal, null);
  assert.equal(result.uniquePeopleTotal, null);
});

test('probe fixture matches the recorded attendance, costs, adverse signals, and decisions in the example', () => {
  const entry = source.find(item => item.id === fixture.probes.methodId);
  const output = entry.steps[3].output;
  const [evening, trusted, familiar] = fixture.probes.records;
  assert.ok(output.includes(evening.sessions[0].attendance.count + ' and ' + evening.sessions[1].attendance.count + ' visits, costing £' + evening.costGBP));
  assert.ok(output.includes(trusted.sessions[0].attendance.count + ' first-time users and the second has ' + trusted.sessions[1].attendance.count + ' visits, costing £' + trusted.costGBP));
  assert.ok(output.includes(familiar.sessions[0].attendance.count + ' people arrive at the first session, costing £' + familiar.costGBP));
  assert.match(entry.steps[2].output, /two sessions and £150/);
  assert.equal(fixture.probes.boundary.maxSessionsPerProbe, 2);
  assert.equal(fixture.probes.boundary.maxCostGBPPerProbe, 150);
  assert.match(output, /not claimed to be 16 different people/);
  assert.match(output, /collects no number/);
  assert.match(output, /stops before sensitive case discussion; the second session is cancelled/);
  assert.match(output, /3 arrivals are not completed advice visits/);
  assert.match(output, /neither isolate a trust effect nor prove safety/);
  assert.match(entry.exampleOutput, /adapt the evening time/);
  assert.match(entry.exampleOutput, /repeat the trusted-host mechanism/);
  assert.match(entry.exampleOutput, /withhold the familiar-venue session/);
});

test('exceeded probe bounds, missing stop conditions, and conversion of a stopped case into advice are rejected', () => {
  let changed = clone(fixture.probes);
  changed.records[0].costGBP = 151;
  assert.throws(() => analyseProbes(changed), /cost exceeds/);
  changed = clone(fixture.probes);
  changed.records[0].sessions.push({ordinal:3,status:'observed',attendance:{metric:'visits',count:1}});
  assert.throws(() => analyseProbes(changed), /sessions exceed/);
  changed = clone(fixture.probes);
  changed.boundary.stopConditions = [];
  assert.throws(() => analyseProbes(changed), /stop conditions/);
  changed = clone(fixture.probes);
  changed.records[2].completedAdviceVisits = 3;
  assert.throws(() => analyseProbes(changed), /stop before casework/);
  changed = clone(fixture.probes);
  changed.records[2].withholdRestart = false;
  assert.throws(() => analyseProbes(changed), /withheld restart/);
  changed = clone(fixture.probes);
  changed.records[2].sessions[1].attendance = {metric:'visits',count:3};
  assert.throws(() => analyseProbes(changed), /cancelled session/);
});

test('recorded probe responses never become automated permission, safety, or effect claims', () => {
  const result = analyseProbes(fixture.probes);
  assert.equal(result.permissionGranted, false);
  assert.equal(result.safetyEstablished, false);
  assert.equal(result.causalEffectEstablished, false);
  assert.match(result.decisionStatus, /does not grant authority/);
  assert.match(result.limit, /not proof of safety/);
});

test('CLI emits the same deterministic report to stdout and an explicit output path without mutating fixtures', () => {
  const runner = path.join(__dirname,'reproduce-decisions.cjs');
  const fixturePath = path.join(__dirname,'..','data','decision-cases.json');
  const before = fs.readFileSync(fixturePath);
  const expected = JSON.stringify(reproduce(fixture),null,2) + '\n';
  const stdout = spawnSync(process.execPath,[runner],{encoding:'utf8'});
  assert.equal(stdout.status,0,stdout.stderr);
  assert.equal(stdout.stdout,expected);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'commission10-decisions-'));
  const output = path.join(directory,'report.json');
  try {
    const written = spawnSync(process.execPath,[runner,'--output',output],{encoding:'utf8'});
    assert.equal(written.status,0,written.stderr);
    assert.equal(written.stdout,'');
    assert.equal(fs.readFileSync(output,'utf8'),expected);
    assert.deepEqual(fs.readFileSync(fixturePath),before);
    const invalid = spawnSync(process.execPath,[runner,'--output'],{encoding:'utf8'});
    assert.equal(invalid.status,1);
    assert.match(invalid.stderr,/Usage:/);
  } finally {
    fs.unlinkSync(output);
    fs.rmdirSync(directory);
  }
});
