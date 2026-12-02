'use strict';
(function (root) {
  function controls(a, b) {
    if (![a, b].every(n => Number.isFinite(n) && n >= 0 && n <= 1.8)) {
      throw new RangeError('Link strengths must be finite values between 0 and 1.8.');
    }
    return a * b;
  }
  function simulate({ a, b, x0 = 8, y0 = 3, steps = 12 }) {
    const gain = controls(a, b);
    if (![x0, y0].every(n => Number.isFinite(n) && n >= 0 && n <= 10)
        || !Number.isInteger(steps) || steps < 0 || steps > 24) {
      throw new RangeError('Use finite starting values from 0 to 10 and 0 to 24 whole steps.');
    }
    const rows = [{ step: 0, x: x0, y: y0 }];
    for (let step = 1; step <= steps; step++) {
      const previous = rows[step - 1];
      rows.push({ step, x: a * previous.y, y: b * previous.x });
    }
    return { a, b, gain, rows };
  }
  function behaviour(a, b) {
    const gain = controls(a, b);
    return Math.abs(gain - 1) < 1e-12 ? 'repeat every two steps'
      : gain < 1 ? 'shrink every two steps' : 'grow every two steps';
  }
  const api = { simulate, behaviour };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.TANGLE_LOOP46 = api;
})(typeof window === 'undefined' ? null : window);
