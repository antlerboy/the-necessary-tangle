'use strict';

// Calculations and recorded decisions only. No intervention authority is inferred.
const fs = require('node:fs');
const path = require('node:path');

function requireObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(name + ' must be an object.');
}
function count(value, name) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new RangeError(name + ' must be a non-negative whole number.');
  return value;
}
function nonNegative(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new RangeError(name + ' must be finite and non-negative.');
  return value;
}
function percentage(numerator, denominator) {
  count(numerator, 'Numerator');
  count(denominator, 'Denominator');
  if (numerator > denominator) throw new RangeError('Numerator cannot exceed its denominator.');
  return denominator === 0 ? null : numerator / denominator * 100;
}
function clockMinutes(value, name) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new RangeError(name + ' must be a 24-hour HH:MM time.');
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}
function compareJourney(input) {
  requireObject(input, 'Journey');
  const start = clockMinutes(input.visitingEnds, 'Visiting end');
  const walking = count(input.walkMinutes, 'Walking minutes');
  if (walking > 1440) throw new RangeError('This clock exercise supports walks of at most one day.');
  const dayOffset = input.departureDayOffset === undefined ? 0 : count(input.departureDayOffset, 'Departure day offset');
  if (dayOffset > 1) throw new RangeError('Departure day offset must be zero or one.');
  const departure = clockMinutes(input.departure, 'Departure') + dayOffset * 1440;
  const arrival = start + walking;
  const minuteOfDay = arrival % 1440;
  return {
    visitingEnds: input.visitingEnds,
    walkMinutes: walking,
    arrival: String(Math.floor(minuteOfDay / 60)).padStart(2, '0') + ':' + String(minuteOfDay % 60).padStart(2, '0'),
    arrivalDayOffset: Math.floor(arrival / 1440),
    departure: input.departure,
    departureDayOffset: dayOffset,
    nominalMarginMinutes: departure - arrival,
    scope: 'Scheduled departure minus assumed arrival, without a boarding buffer, reliability, onward-connection, or accessibility claim.'
  };
}
function analyseCohort(input) {
  requireObject(input, 'Cohort');
  for (const field of ['starts', 'submitted', 'returned', 'abandoned']) count(input[field], field);
  nonNegative(input.helpMinutes, 'Help minutes');
  if (input.submitted + input.abandoned !== input.starts) throw new RangeError('Starts must reconcile with submitted plus abandoned requests.');
  if (input.returned > input.submitted) throw new RangeError('Returned requests cannot exceed submitted requests.');
  return {
    starts: input.starts,
    submitted: input.submitted,
    returned: input.returned,
    abandoned: input.abandoned,
    helpMinutes: input.helpMinutes,
    returnedPercentOfSubmitted: percentage(input.returned, input.submitted),
    abandonedPercentOfStarts: percentage(input.abandoned, input.starts)
  };
}
function difference(after, before) {
  return after === null || before === null ? null : after - before;
}
function analyseProcess(input) {
  requireObject(input, 'Process case');
  if (input.followUpDays !== 7) throw new RangeError('This recorded case uses the same seven-day follow-up window for both cohorts.');
  if (input.recordedDecision !== 'adapt' || input.withholdWiderAdoption !== true) throw new Error('The recorded fictional decision is adapt with wider adoption withheld.');
  const baseline = analyseCohort(input.baseline);
  const test = analyseCohort(input.test);
  return {
    baseline,
    test,
    changes: {
      returnedPercentagePoints: difference(test.returnedPercentOfSubmitted, baseline.returnedPercentOfSubmitted),
      abandonedPercentagePoints: difference(test.abandonedPercentOfStarts, baseline.abandonedPercentOfStarts),
      helpMinutes: test.helpMinutes - baseline.helpMinutes
    },
    recordedDecision: input.recordedDecision,
    withholdWiderAdoption: input.withholdWiderAdoption,
    decisionStatus: 'A recorded fictional judgement, not a rule that these calculations apply automatically to other situations.',
    recordedAction: input.recordedAction,
    causalEffectEstablished: false,
    limit: input.limit
  };
}
function analyseProbes(input) {
  requireObject(input, 'Probe case');
  requireObject(input.boundary, 'Probe boundary');
  const maxSessions = count(input.boundary.maxSessionsPerProbe, 'Maximum sessions');
  const maxCost = nonNegative(input.boundary.maxCostGBPPerProbe, 'Maximum cost');
  if (maxSessions < 1 || maxCost <= 0 || !input.boundary.stopRole || !input.boundary.continuationRole) throw new Error('A session limit, cost boundary, and named authority roles are required.');
  if (!Array.isArray(input.boundary.stopConditions) || !['confidentiality_cannot_be_maintained', 'participant_reports_harm'].every(value => input.boundary.stopConditions.includes(value))) throw new Error('Both recorded stop conditions are required.');
  if (!Array.isArray(input.records) || input.records.length !== 3 || new Set(input.records.map(record => record.id)).size !== 3) throw new Error('The recorded portfolio has three distinct probes.');
  const decisions = {
    evening: 'adapt_time_after_transport_check',
    'trusted-host': 'bounded_repeat_with_different_group_and_same_safeguards',
    'familiar-venue': 'withhold_restart_until_private_arrangement_tested'
  };
  let plannedSessionSlots = 0;
  let initiatedSessions = 0;
  let observedSessions = 0;
  let cancelledSessions = 0;
  const records = input.records.map(record => {
    requireObject(record, 'Probe record');
    nonNegative(record.costGBP, 'Probe cost');
    if (record.costGBP > maxCost) throw new RangeError('Probe cost exceeds its stated boundary.');
    if (!Array.isArray(record.sessions) || record.sessions.length < 1 || record.sessions.length > maxSessions) throw new RangeError('Probe sessions exceed or omit the stated boundary.');
    if (!Object.hasOwn(decisions, record.id) || record.recordedDecision !== decisions[record.id]) throw new Error('The recorded probe decision has changed.');
    if (!Array.isArray(record.participantObservations) || record.participantObservations.length === 0 || record.participantObservations.some(item => item.kind !== 'invented' || typeof item.text !== 'string' || !item.text)) throw new Error('Participant observations must be explicitly invented.');
    if (!Array.isArray(record.adverseSignals) || typeof record.stopThresholdTriggeredOnRecordedEvidence !== 'boolean' || typeof record.withholdRestart !== 'boolean') throw new Error('Adverse signals and the recorded stop response are required.');
    if (record.completedAdviceVisits !== null) count(record.completedAdviceVisits, 'Completed advice visits');
    const ordinals = new Set();
    const attendance = [];
    for (const session of record.sessions) {
      count(session.ordinal, 'Session ordinal');
      if (session.ordinal < 1 || ordinals.has(session.ordinal)) throw new Error('Session ordinals must be positive and distinct.');
      ordinals.add(session.ordinal);
      plannedSessionSlots++;
      if (!['observed', 'stopped_before_casework', 'cancelled'].includes(session.status)) throw new Error('Unknown session status.');
      if (session.status === 'cancelled') {
        cancelledSessions++;
        if (session.attendance !== null) throw new Error('A cancelled session must not fabricate attendance.');
      } else {
        initiatedSessions++;
        if (session.status === 'observed') observedSessions++;
        requireObject(session.attendance, 'Session attendance');
        if (!['visits', 'first_time_users', 'arrivals'].includes(session.attendance.metric)) throw new Error('Attendance metric is missing or unknown.');
        count(session.attendance.count, 'Attendance');
        attendance.push({session: session.ordinal, status: session.status, metric: session.attendance.metric, count: session.attendance.count});
      }
    }
    if (record.id === 'familiar-venue' && (!record.stopThresholdTriggeredOnRecordedEvidence || !record.withholdRestart || record.caseworkStarted !== false || record.completedAdviceVisits !== 0 || !record.sessions.some(session => session.status === 'stopped_before_casework') || !record.adverseSignals.includes('confidentiality_cannot_be_maintained'))) throw new Error('The familiar-venue record must preserve its confidentiality stop before casework and withheld restart.');
    const metrics = new Set(attendance.map(item => item.metric));
    const comparableAttendanceTotal = metrics.size === 1 ? {metric: attendance[0].metric, count: attendance.reduce((total, item) => total + item.count, 0)} : null;
    return {
      id: record.id,
      costGBP: record.costGBP,
      attendance,
      comparableAttendanceTotal,
      uniquePeopleAcrossSessions: null,
      completedAdviceVisits: record.completedAdviceVisits,
      participantObservations: record.participantObservations,
      adverseSignals: record.adverseSignals,
      stopThresholdTriggeredOnRecordedEvidence: record.stopThresholdTriggeredOnRecordedEvidence,
      recordedDecision: record.recordedDecision,
      withholdRestart: record.withholdRestart
    };
  });
  return {
    boundary: input.boundary,
    plannedSessionSlots,
    initiatedSessions,
    observedSessions,
    cancelledSessions,
    records,
    portfolioAttendanceTotal: null,
    uniquePeopleTotal: null,
    permissionGranted: false,
    safetyEstablished: false,
    causalEffectEstablished: false,
    decisionStatus: 'The software reproduces recorded fictional choices and checks stated bounds; it does not grant authority or judge that an intervention is safe.',
    limit: input.limit
  };
}
function reproduce(fixture) {
  requireObject(fixture, 'Fixture');
  if (fixture.schemaVersion !== '1.0' || fixture.synthetic !== true || fixture.editorialStatus !== 'candidate') throw new Error('Use the labelled synthetic editorial candidate fixture.');
  const timing = fixture.ssm;
  requireObject(timing, 'SSM timing case');
  return {
    schemaVersion: '1.0',
    synthetic: true,
    editorialStatus: 'candidate',
    sourceFile: fixture.sourceFile,
    scope: fixture.scope,
    ssm: {
      existing: compareJourney({visitingEnds: timing.visitingEnds, walkMinutes: timing.walkMinutes, departure: timing.existingDeparture}),
      trial: compareJourney({visitingEnds: timing.visitingEnds, walkMinutes: timing.walkMinutes, departure: timing.trialDeparture}),
      slowerWalkingSensitivity: compareJourney({visitingEnds: timing.visitingEnds, walkMinutes: timing.sensitivity.walkMinutes, departure: timing.trialDeparture}),
      sensitivityStatus: timing.sensitivity.status,
      recordedDecision: timing.recordedDecision,
      optimumEstablished: false,
      accessEstablished: false,
      limit: timing.limit
    },
    processImprovement: analyseProcess(fixture.processImprovement),
    probes: analyseProbes(fixture.probes)
  };
}
function loadFixture(filename = path.join(__dirname, '..', 'data', 'decision-cases.json')) {
  return JSON.parse(fs.readFileSync(filename, 'utf8'));
}
function main(argv) {
  if (argv.length !== 0 && !(argv.length === 2 && argv[0] === '--output' && argv[1])) throw new Error('Usage: node test/reproduce-decisions.cjs [--output path]');
  const text = JSON.stringify(reproduce(loadFixture()), null, 2) + '\n';
  if (argv.length === 0) process.stdout.write(text);
  else {
    const destination = path.resolve(argv[1]);
    fs.mkdirSync(path.dirname(destination), {recursive: true});
    fs.writeFileSync(destination, text);
  }
}
module.exports = {percentage, compareJourney, analyseCohort, analyseProcess, analyseProbes, reproduce, loadFixture};
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
}
