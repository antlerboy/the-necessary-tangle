'use strict';
(function () {
  const experiment = document.getElementById('loop-experiment');
  if (!experiment || !window.TANGLE_LOOP46) return;
  const aInput = document.getElementById('link-a');
  const bInput = document.getElementById('link-b');
  const format = n => n !== 0 && Math.abs(n) < 0.001 ? n.toExponential(4) : n.toLocaleString('en-GB', { maximumSignificantDigits: 6 });
  function render() {
    const a = Number(aInput.value), b = Number(bInput.value);
    const result = window.TANGLE_LOOP46.simulate({ a, b });
    document.getElementById('a-value').textContent = a.toFixed(1);
    document.getElementById('b-value').textContent = b.toFixed(1);
    document.getElementById('loop-result').textContent = 'In this map, deviations '
      + window.TANGLE_LOOP46.behaviour(a, b) + '. The two-step gain a × b is ' + format(result.gain) + '.';
    const highest = Math.max(8, ...result.rows.flatMap(row => [row.x, row.y]));
    const left = 48, top = 16, plotWidth = 440, plotHeight = 184;
    for (const [variable, id] of [['x', 'x-line'], ['y', 'y-line']]) {
      document.getElementById(id).setAttribute('points', result.rows.map(row =>
        (left + plotWidth * row.step / 12).toFixed(2) + ',' + (top + plotHeight * (1 - row[variable] / highest)).toFixed(2)
      ).join(' '));
    }
    document.getElementById('plot-high').textContent = format(highest);
    const last = result.rows[result.rows.length - 1];
    document.getElementById('plot-description').textContent = 'Both variables start at x=8 and y=3. After twelve discrete steps, x is '
      + format(last.x) + ' and y is ' + format(last.y) + '. Rounded numerical values appear in the table.';
    document.querySelector('.loop-table caption').textContent = 'Dimensionless values, rounded for reading; a=' + a.toFixed(1) + ', b=' + b.toFixed(1) + '.';
    const body = document.getElementById('loop-values');
    body.replaceChildren();
    for (const row of result.rows) {
      const tr = document.createElement('tr');
      for (const [index, value] of [row.step, format(row.x), format(row.y)].entries()) {
        const cell = document.createElement(index ? 'td' : 'th');
        if (!index) cell.scope = 'row';
        cell.textContent = value;
        tr.appendChild(cell);
      }
      body.appendChild(tr);
    }
  }
  for (const input of [aInput, bInput]) input.addEventListener('input', render);
  for (const button of experiment.querySelectorAll('button[data-a]')) {
    button.addEventListener('click', () => {
      aInput.value = button.dataset.a;
      bInput.value = button.dataset.b;
      render();
    });
  }
  experiment.classList.add('ready');
  render();
})();
