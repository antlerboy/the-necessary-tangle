'use strict';
(function (root) {
  const concerns = Object.freeze({
    local: {label: 'A repeatable local process is failing', methods: ['process-improvement'], why: 'Observe the work and check its variation before widening the inquiry.'},
    perspectives: {label: 'People disagree about what improvement means', methods: ['ssm', 'psms'], why: 'Make different purposes and assumptions inspectable before comparing options.'},
    boundary: {label: 'Some affected people or costs are being excluded', methods: ['csh', 'churchman'], why: 'Challenge who can define success, control resources, and speak for those affected.'},
    viability: {label: 'Local autonomy, coordination, and adaptation are failing', methods: ['vsm'], why: 'Investigate regulatory functions and communication at a stated organisational level.'},
    accumulation: {label: 'A backlog or resource builds up over time', methods: ['system-dynamics'], why: 'Account for stocks, flows, and delays before testing a feedback explanation.'},
    variety: {label: 'Demand differs more than our responses can handle', methods: ['variety'], why: 'Distinguish the cases that require different responses and check regulatory capacity.'},
    uncertain: {label: 'We cannot reliably predict how an intervention will work', methods: ['complexity-probes'], why: 'Compare bounded experiments with explicit signals, stop rules, and authority to act.'},
    contradiction: {label: 'Improving one feature seems to worsen another', methods: ['triz'], why: 'Specify the contradiction and explore ways to separate its requirements.'},
    resistance: {label: 'A reform repeatedly produces compensating responses', methods: ['meadows', 'system-dynamics'], why: 'Trace the feedback hypothesis and the evidence that might disprove it.'},
    interaction: {label: 'The same conflict recurs across organisational roles', methods: ['oshry', 'bateson'], why: 'Explore structural conditions and interaction patterns without diagnosing personalities.'},
    observer: {label: 'Our inquiry or measure may be changing the situation', methods: ['second-order', 'bateson'], why: 'Make the observer, distinctions, and effects of inquiry part of what is examined.'},
    design: {label: 'We need to design a different service', methods: ['ackoff'], why: 'Explore a desirable design and the assumptions needed to bring it about.'},
    evaluation: {label: 'We need to judge what changed and why', methods: ['evaluation'], why: 'Separate a change in outcomes from a defensible claim about contribution or causation.'},
    allocation: {label: 'We must allocate scarce resources against agreed goals', methods: ['optimisation'], why: 'Represent the objective, constraints, and fairness assumptions explicitly.'}
  });
  function choose(input) {
    if (!input || !Object.hasOwn(concerns, input.concern)) throw new Error('Choose a situation from the list.');
    for (const field of ['purposeAgreed', 'excluded', 'bounded']) {
      if (typeof input[field] !== 'boolean') throw new Error('Answer each context question.');
    }
    let methods = [...concerns[input.concern].methods];
    const reasons = [concerns[input.concern].why];
    if (!input.purposeAgreed && input.concern === 'allocation') {
      methods = ['ssm', 'psms'];
      reasons.unshift('Defer optimisation until the objective, constraints, and fairness criteria are agreed. Use purpose inquiry and problem structuring to investigate the disagreement first.');
    } else if (!input.purposeAgreed && ['local', 'design'].includes(input.concern)) {
      methods = ['ssm', ...methods];
      reasons.unshift('The purpose is contested. Investigate it before treating an objective or performance measure as agreed.');
    } else if (!input.purposeAgreed) {
      reasons.unshift('Declare the purpose and evaluation criteria, and investigate disagreement before interpreting results. The aid does not establish consensus.');
    }
    if (input.concern === 'contradiction') {
      reasons.push('A conflict between stakeholders’ values is not automatically a technical contradiction. Check what must improve, what worsens, and whether the requirements concern the same system before using TRIZ.');
    }
    if (input.excluded && input.concern !== 'boundary') {
      methods.unshift('csh');
      reasons.unshift('Review exclusions and representation before allowing the model to settle a decision.');
    }
    if (input.concern === 'uncertain' && !input.bounded) {
      methods = input.excluded ? ['csh', 'psms', 'evaluation'] : ['psms', 'evaluation'];
      reasons.push('Do not run a probe yet: the harm cannot currently be bounded or stopped. Establish safeguards and authority first.');
    }
    return {methods: [...new Set(methods)].slice(0, 3), reasons,
      limit: 'This is a starting recommendation for discussion. It does not diagnose the situation, grant permission to intervene, or establish competence.'};
  }
  function number(value, name, integer = false, max = 1000000000) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') throw new Error(name + ' is required.');
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || n > max || (integer && !Number.isInteger(n))) throw new Error(name + ' must be a finite, non-negative ' + (integer ? 'whole number' : 'number') + ' no greater than ' + max + '.');
    return n;
  }
  function queue(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Enter the backlog, arrivals, capacity, and days.');
    let backlog = number(input.initial, 'Initial backlog');
    const arrivals = number(input.arrivals, 'Daily arrivals');
    const capacity = number(input.capacity, 'Daily capacity');
    const days = number(input.days, 'Days', true, 365);
    if (days < 1) throw new Error('Days must be between 1 and 365.');
    const rows = [];
    for (let day = 1; day <= days; day++) {
      const opening = backlog;
      const completed = Math.min(opening + arrivals, capacity);
      backlog = opening + arrivals - completed;
      rows.push({day, opening, arrivals, completed, closing: backlog, unused: capacity - completed});
    }
    return {rows, final: backlog, completed: rows.reduce((a, r) => a + r.completed, 0)};
  }
  const api = {concerns, choose, queue};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MethodChoice = api;
})(typeof window === 'object' ? window : globalThis);
