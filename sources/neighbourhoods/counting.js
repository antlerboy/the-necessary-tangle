/* Five distinct labels, ten unordered pairs. Shared with the enumeration test. */
(function () {
  'use strict';
  const names = ['Housing','Poverty','Criminal justice','Mental health','Substance misuse'];
  const pairs = names.flatMap((_,a) => names.slice(a+1).map((_,i) => String(a) + (a+1+i)));
  const choose = (n,k) => {
    let ways = 1;
    for (let i=1; i<=k; i++) ways = ways * (n+1-i) / i;
    return ways;
  };
  function project(labels) {
    return pairs.filter(pair => [...pair].every(x => labels.includes(x)));
  }
  function measure(selected) {
    const links = pairs.filter(x=>selected.includes(x));
    const nodes = names.map((_,i)=>String(i));
    const degrees = nodes.map(x=>links.filter(pair=>pair.includes(x)).length);
    const components = new Set();
    const memberships = nodes.slice();
    for (const [a,b] of links) {
      const left = memberships[a], right = memberships[b];
      for (const x of nodes) if (memberships[x] === right) memberships[x] = left;
    }
    for (const x of nodes) if (degrees[x]) components.add(memberships[x]);
    let triangles = 0;
    for (const [a,b] of links) {
      for (const c of nodes) if (b<c && links.includes(a+c) && links.includes(b+c)) triangles++;
    }
    return {links, degrees, triangles, groups:components.size, isolated:degrees.filter(d=>!d).length,
      ways:choose(pairs.length,links.length)};
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = {pairs, choose, project, measure};
    return;
  }
  const $ = id=>document.getElementById(id);
  const inputs = mode=>[...$(mode).querySelectorAll('input')];
  const label = pair=>names[pair[0]] + ' and ' + names[pair[1]];
  const plural = (n,word,ending='s')=>n+' '+word+(n===1?'':ending);
  const url = (mode,items)=>'?' + mode + '=' + items.join(mode==='record'?'':'.') + '#experiment';
  const circles = [...$('graph').querySelectorAll('.labels > g')];
  const lines = pairs.map(pair=>{
    const el = document.createElementNS('http://www.w3.org/2000/svg','line');
    [...pair].forEach((key,i)=>{
      const {matrix} = circles[key].transform.baseVal.getItem(0);
      el.setAttribute('x'+(i+1),matrix.e);
      el.setAttribute('y'+(i+1),matrix.f);
    });
    $('edges').appendChild(el);
    return el;
  });
  function render() {
    const params = new URLSearchParams(location.search);
    const linkMode = params.has('links');
    let mode = linkMode ? 'links' : 'record';
    const raw = linkMode ? params.get('links') : (params.get('record')??'013');
    let items = raw.length ? raw.split(linkMode?'.':'') : [];
    const valid = !((linkMode && params.has('record')) || new Set(items).size !== items.length ||
      !items.every(k=>linkMode ? pairs.includes(k) : /^[0-4]$/.test(k)));
    $('badExample').hidden = valid;
    if (!valid) { mode='record'; items=['0','1','3']; }
    const one = mode==='record';
    $('record').hidden = !one;
    $('links').hidden = one;
    const {links,degrees,triangles,groups,isolated,ways} = measure(one?project(items):items);
    inputs(mode).forEach(el=>{el.checked = items.includes(el.value);});
    circles.forEach((el,i)=>el.classList.toggle('connected',degrees[i] > 0));
    lines.forEach((el,i)=>el.classList.toggle('drawn',links.includes(pairs[i])));
    $('graphicText').textContent = links.length ? links.map(label).join('. ')+'.' : 'No pairs selected.';
    $('outcome').textContent = [plural(links.length,'link'),plural(triangles,'triangle'),plural(groups,'linked group'),
      plural(isolated,'single label')].join(' · ');
    $('whatChanged').textContent = ways === 1 ? 'Only one network has this many links.' :
      `This is one of ${ways} possible networks with ${plural(links.length,'link')}.`;
    $('assumption').textContent = one ?
      (items.length<2 ? 'A pair needs at least two labels.' :
      `One record, ${items.length} labels. We draw a line between each pair.`) :
      'Each selected pair comes from a separate record. No record contains a third label.';
    $('convert').textContent = one ? 'Edit pairs separately' : 'Try a single record';
    $('convert').href = one ? url('links',links) : url('record',degrees.flatMap((d,i)=>d?[i]:[]));
    $('empty').href = url(mode,[]);
    $('full').href = url(mode,inputs(mode).map(el=>el.value));
    $('copyCount').href = url(mode,items);
    for (const a of document.querySelectorAll('#experiment>nav a')) {
      if (a.getAttribute('href') === url(mode,items)) a.setAttribute('aria-current','true');
      else a.removeAttribute('aria-current');
    }
    $('experiment').hidden = false;
  }
  $('experiment').addEventListener('change', event=>{
    const mode = event.target.closest('fieldset').id;
    const selected = inputs(mode).filter(el=>el.checked).map(el=>el.value);
    history.pushState({},'',url(mode,selected));
    render();
  });
  $('experiment').addEventListener('click',event=>{
    const a = event.target.closest('a');
    if (!a || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (a.href !== location.href) history.pushState({},'',a.href);
    render();
    if (a.id==='convert') document.querySelector('#experiment fieldset:not([hidden]) input').focus();
  });
  window.addEventListener('popstate',render);
  render();
})();
