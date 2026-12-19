/* Retry only transient HTTP 503 on read-only, explicitly live checks. */
const assert = require('node:assert/strict');
const delays = [1000, 2000];
async function readWith503Retry(read, { live = false, label = 'live read', wait = ms => new Promise(resolve => setTimeout(resolve, ms)), warn = console.warn } = {}) {
  let response = await read();
  if (!live) return response;
  for (const delay of delays) {
    if (response.status() !== 503) break;
    warn(`${label}: HTTP 503; retrying read after ${delay}ms`);
    await wait(delay);
    response = await read();
  }
  return response;
}
async function verifyRetryPolicy() {
  async function check(statuses, live, expected, expectedCalls) {
    let calls = 0;
    const waited = [];
    const response = await readWith503Retry(async () => {const status = statuses[calls++]; return {status: () => status};}, {live, wait: async ms => waited.push(ms), warn: () => {}});
    assert.equal(response.status(), expected);
    assert.equal(calls, expectedCalls);
    assert.deepEqual(waited, delays.slice(0, expectedCalls - 1));
  }
  await check([200], true, 200, 1);
  await check([503, 200], true, 200, 2);
  await check([503, 503, 200], true, 200, 3);
  await check([503, 503, 503], true, 503, 3);
  await check([503, 404], true, 404, 2);
  await check([404], true, 404, 1);
  await check([429], true, 429, 1);
  await check([503], false, 503, 1);
  let calls = 0;
  await assert.rejects(readWith503Retry(async () => {calls++; throw new Error('navigation failure');}, {live: true}), /navigation failure/);
  assert.equal(calls, 1);
}
module.exports = {readWith503Retry, verifyRetryPolicy};
if (require.main === module) verifyRetryPolicy().then(() => console.log('Nine retry-policy cases passed')).catch(error => {console.error(error); process.exitCode = 1;});
