'use strict';
(function (root) {
  const SCHEMA = 'tangle-method-choice-worksheet';
  const VERSION = '0.02';
  const MAX_DOCUMENT_LENGTH = 5 * 1024 * 1024;
  const MAX_RESPONSE_LENGTH = 50000;
  const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

  function record(value, name) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(name + ' must be an object.');
    return value;
  }
  function keys(value, allowed, required, name) {
    record(value, name);
    if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error(name + ' contains an unsupported field.');
    if (required.some(key => !has(value, key))) throw new Error(name + ' is missing a required field.');
  }
  function specification(spec) {
    record(spec, 'Worksheet specification');
    if (!Array.isArray(spec.fields) || !Array.isArray(spec.concerns) || typeof spec.validateQueue !== 'function') throw new Error('Worksheet specification is incomplete.');
    const prompts = new Set();
    for (const field of spec.fields) {
      record(field, 'Worksheet field');
      if (typeof field.method !== 'string' || typeof field.prompt !== 'string') throw new Error('Worksheet field identifiers must be text.');
      const key = JSON.stringify([field.method, field.prompt]);
      if (prompts.has(key)) throw new Error('Worksheet specification contains a duplicate prompt.');
      prompts.add(key);
    }
    if (spec.concerns.some(concern => typeof concern !== 'string') || new Set(spec.concerns).size !== spec.concerns.length) throw new Error('Worksheet concerns must be distinct text identifiers.');
    return {prompts, concerns: new Set(spec.concerns), validateQueue: spec.validateQueue};
  }
  function responses(value, spec) {
    if (!Array.isArray(value)) throw new Error('Responses must be a list.');
    const seen = new Set();
    return value.map(item => {
      keys(item, ['method', 'prompt', 'response'], ['method', 'prompt', 'response'], 'Response');
      if (typeof item.method !== 'string' || typeof item.prompt !== 'string') throw new Error('Response identifiers must be text.');
      const key = JSON.stringify([item.method, item.prompt]);
      if (!spec.prompts.has(key)) throw new Error('A response refers to an unknown worksheet prompt.');
      if (seen.has(key)) throw new Error('A worksheet prompt has more than one response.');
      seen.add(key);
      if (typeof item.response !== 'string') throw new Error('Worksheet notes must be text.');
      if (item.response.length > MAX_RESPONSE_LENGTH) throw new Error('A worksheet note exceeds 50,000 characters.');
      return {method: item.method, prompt: item.prompt, response: item.response};
    });
  }
  function choice(value, spec) {
    const names = ['concern', 'purpose', 'excluded', 'bounded'];
    keys(value, names, names, 'Method choice');
    if (typeof value.concern !== 'string' || !spec.concerns.has(value.concern)) throw new Error('Method choice refers to an unknown situation.');
    for (const name of ['purpose', 'excluded', 'bounded']) {
      if (value[name] !== 'yes' && value[name] !== 'no') throw new Error('Method choice answers must be yes or no.');
    }
    return {concern: value.concern, purpose: value.purpose, excluded: value.excluded, bounded: value.bounded};
  }
  function queue(value, spec) {
    const names = ['initial', 'arrivals', 'capacity', 'days'];
    keys(value, names, names, 'Queue');
    const clean = {};
    for (const name of names) {
      const input = value[name];
      if (typeof input !== 'number' && typeof input !== 'string') throw new Error('Queue values must be non-negative whole numbers.');
      if (typeof input === 'string' && !/^\d+$/.test(input)) throw new Error('Queue values must be non-negative whole numbers.');
      const number = Number(input);
      if (!Number.isFinite(number) || !Number.isInteger(number) || number < 0) throw new Error('Queue values must be finite non-negative whole numbers.');
      clean[name] = input;
    }
    try {
      spec.validateQueue({...clean});
    } catch (error) {
      throw new Error('Queue: ' + (error && error.message ? error.message : 'invalid values.'));
    }
    return clean;
  }
  function validateDocument(state, spec) {
    record(state, 'Worksheet document');
    if (state.version === '0.01') {
      keys(state, ['version', 'responses'], ['version', 'responses'], 'Legacy worksheet document');
      return {version: '0.01', legacy: true, choice: null, queue: null, responses: responses(state.responses, spec)};
    }
    if (state.version !== VERSION) throw new Error('Unsupported worksheet version.');
    keys(state, ['schema', 'version', 'choice', 'queue', 'responses'], ['schema', 'version', 'choice', 'queue', 'responses'], 'Worksheet document');
    if (state.schema !== SCHEMA) throw new Error('Unsupported worksheet schema.');
    return {version: VERSION, legacy: false, choice: choice(state.choice, spec), queue: queue(state.queue, spec), responses: responses(state.responses, spec)};
  }
  function validate(state, spec) {
    return validateDocument(state, specification(spec));
  }
  function parse(text, spec) {
    if (typeof text !== 'string') throw new Error('Worksheet document must be text.');
    if (text.length > MAX_DOCUMENT_LENGTH) throw new Error('Worksheet document exceeds the 5 MiB text limit.');
    let document;
    try {
      document = JSON.parse(text);
    } catch (error) {
      throw new Error('Worksheet document is not valid JSON.');
    }
    return validate(document, spec);
  }
  function serialise(state, spec) {
    keys(state, ['schema', 'version', 'legacy', 'choice', 'queue', 'responses'], ['choice', 'queue', 'responses'], 'Worksheet state');
    if ((has(state, 'schema') && state.schema !== SCHEMA) || (has(state, 'version') && state.version !== VERSION) || (has(state, 'legacy') && state.legacy !== false)) throw new Error('Only a current worksheet state with complete context can be exported.');
    const clean = validate({schema: SCHEMA, version: VERSION, choice: state.choice, queue: state.queue, responses: state.responses}, spec);
    const text = JSON.stringify({schema: SCHEMA, version: VERSION, choice: clean.choice, queue: clean.queue, responses: clean.responses}, null, 2);
    if (text.length > MAX_DOCUMENT_LENGTH) throw new Error('Worksheet document exceeds the 5 MiB text limit.');
    return text;
  }

  const api = Object.freeze({validate, parse, serialise});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WorksheetSession = api;
})(typeof window === 'object' ? window : globalThis);
