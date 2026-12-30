/* An original, finite regulation game. Enumerate the legal policies, with
 * one move per observation. The user never has to guess any probabilities. */
(function () {
  'use strict';
  const compass = ['North','East','South','West'];
  const names = ['None','¼ turn','½ turn','¾ turn'];
  const gears = {
    dial: [0,1,2,3], bits:[0,1,2,3], joined:[0,3], half:[0,2], slip:[0,1,2,2]
  };
  const signals = {full:[0,1,2,3],pair:[0,0,1,1],none:[0,0,0,0]};
  const response = {free:[0,1,2,3],catch:[0,0,2,2]};
  const unique = values => [...new Set(values)];
  const range = [0,1,2,3];
  function challenge(settings) {
    const {kit,read,stop} = settings;
    const moves = gears[kit], fixed = response[stop];
    const light = fixed.map(x=>signals[read][x]);
    const observations = unique(light);
    function attempt(rule) {
      const turn = light.map(x=>moves[rule[observations.indexOf(x)]]);
      const end = fixed.map((x,i)=>(x + 4 - turn[i]) % 4);
      return {rule, turn, end, hits:end.filter(x=>x===0).length, spread:unique(end).length};
    }
    const alternatives = observations.reduce(list=>list.flatMap(p=>moves.map((_,i)=>p+i)),['']);
    const rules = alternatives.map(attempt).sort((a,b)=>b.hits - a.hits || a.spread - b.spread || a.rule.localeCompare(b.rule));
    const best = rules[0], fewest = Math.min(...rules.map(x=>x.spread));
    const histogram = range.concat(4).map(i=>rules.filter(r=>r.hits===i).length);
    return {moves,fixed,light,observations,rules,histogram,best,fewest};
  }
  function readSettings(query) {
    const params = new URLSearchParams(query);
    let invalid = false;
    const value = (name,table,fallback) => {
      if (!params.has(name)) return fallback;
      if (Object.hasOwn(table,params.get(name))) return params.get(name);
      invalid = true;
      return fallback;
    };
    const settings = {kit:value('kit',gears,'dial'),read:value('read',signals,'full'),stop:value('stop',response,'free')};
    const data = challenge(settings);
    const rule = params.get('rule') ?? '';
    const current = data.rules.find(r=>r.rule===rule);
    if (!current && params.has('rule')) invalid = true;
    return {settings,data,invalid,current:current || data.rules.find(r=>/^0+$/.test(r.rule))};
  }
  function address(settings,rule) {
    const params = new URLSearchParams();
    if (settings.read !== 'full') params.set('read',settings.read);
    if (settings.kit !== 'dial') params.set('kit',settings.kit);
    if (settings.stop !== 'free') params.set('stop',settings.stop);
    params.set('rule',rule);
    return '?' + params + '#regulator';
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {challenge,readSettings,address,gears,signals,response};
    return;
  }
  const get = id=>document.getElementById(id);
  const panel = get('regulator');
  const word = (n,what) => n+' '+what+(n===1?'':'s');
  let state;
  const lightName = (read,i)=> read==='full'?compass[i]:read==='none'?'A':'AB'[i];
  const display = i=>`<svg class="pointer" aria-hidden="true" viewBox="0 0 32 32" width="25" height="25">
    <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor"/>
    <path d="M16 4 21 20 16 18 11 20Z M15 18h2v9h-2Z" fill="currentColor" transform="rotate(${90*i},16,16)"/>
    </svg> ${compass[i]}`;
  function update() {
    const {data,settings,current} = state;
    const {moves,observations,fixed,light,best,rules,histogram,fewest} = data;
    const selected = settings.kit;
    const more = {
      dial:'Each position selects a different turn.',
      bits:'The first switch gives a quarter turn and the second gives half a turn. Use both for three quarters.',
      joined:'Both switches are off or both are on. You can leave the pointer alone or turn it back three quarters.',
      half:'There are two actions. Leave the pointer alone or turn it halfway round.',
      slip:'Dial positions 3 and 4 both turn the pointer back half a turn.'
    };
    get('rulesNote').textContent = (settings.stop==='catch'?'The catch moves east to north and west to south. ':'') +
      (settings.read==='pair'?'A means north or east. B means south or west. ':settings.read==='none'?'Every direction gives the same reading. ':'') + more[selected];
    get('gusts').innerHTML = range.map(i=>`<tr>
      <th scope="row">${display(i)}</th>
      <td>${settings.stop==='free'?'–':display(fixed[i])}</td>
      <td>${lightName(settings.read,light[i])}</td>
      <td>${names[current.turn[i]]}</td>
      <td class="${current.end[i]?'miss':'hit-target'}">${display(current.end[i])}</td>
    </tr>`).join('');
    get('held').textContent = `North after ${current.hits} of 4 gusts. ${current.spread===1?'The pointer always ends in the same place.':'There are '+current.spread+' different end directions.'}`;
    const why = best.hits===4 ? 'Every gust can end at north.' :
      moves.length>unique(moves).length && settings.stop==='free' && settings.read==='full' ?
        'One turn is missing. Two settings do the same thing.' :
      observations.length < unique(fixed).length ? 'Some directions give the same reading but need different turns.' :
      'At least one turn you need is unavailable.';
    get('bound').textContent = `The best rule gets ${best.hits} of 4. ${why}`;
    get('varietyCounts').textContent = [word(observations.length,'reading'),word(moves.length,'setting'),
      word(unique(moves).length,'distinct turn'),word(rules.length,'possible rule')].join(' · ');
    get('best').href = address(settings,best.rule);
    get('shareRule').href = address(settings,current.rule);
    get('howMany').textContent = `With ${word(moves.length,'setting')} for each of ${word(observations.length,'reading')}, you can make ${word(rules.length,'rule')}. A rule uses the same turn whenever it sees the same reading. The smallest achievable number of end directions is ${fewest}.`;
    // Show the distribution, including unattainable counts, and an example
    // for each. An all-north score and the number of end states can differ.
    get('allRules').innerHTML = `<table><caption>All rules grouped by result</caption>
      <thead><tr><th scope="col">At north</th><th scope="col">Rules</th><th scope="col">Example</th></tr></thead>
      <tbody>${histogram.map((count,i)=>{
        const example = rules.find(r=>r.hits===i);
        return `<tr><th scope="row">${i} of 4</th><td>${count}</td><td>${count ?
          `<a href="${address(settings,example.rule)}">Try ${i} of 4</a>`:'None'}</td></tr>`;
      }).join('')}</tbody></table>`;
  }
  function load() {
    state = readSettings(location.search);
    const {data,settings,current,invalid} = state;
    get('settingNotice').hidden = !invalid;
    get('settingNotice').textContent = invalid ? 'This link included an unavailable setting. Check the controls and choose a new rule.' : '';
    for (const [k,v] of Object.entries(settings)) get(k).value = v;
    const bits = ['Both off','First only','Second only','Both on'];
    get('turns').innerHTML = data.observations.map((signal,i)=>
      `<label>${settings.read==='full'?'If ':'Light '}${lightName(settings.read,signal)}
      <select name="turn${i}">${data.moves.map((move,j)=>{
        const text = settings.kit==='bits' ? bits[j] :
          settings.kit==='joined' ? bits[j?3:0] : settings.kit==='slip'? (j+1)+' · '+names[move] : names[move];
        return `<option value="${j}" ${+current.rule[i]===j?'selected':''}>${text}</option>`;
      }).join('')}</select></label>`).join('');
    update();
    panel.hidden = false;
  }
  panel.addEventListener('change',event=>{
    if (event.target.closest('#turns')) {
      const rule = [...get('turns').querySelectorAll('select')].map(s=>s.value).join('');
      state.current = state.data.rules.find(r=>r.rule===rule);
      get('settingNotice').hidden = true;
      history.replaceState({},'',address(state.settings,rule));
      update();
      return;
    }
    const settings = {kit:get('kit').value,read:get('read').value,stop:get('stop').value};
    const next = challenge(settings);
    // Keep the action used for the first gust behind each new reading.
    // A turn no longer offered falls back to no turn.
    const rule = next.observations.map(s=>Math.max(0,next.moves.indexOf(state.current.turn[next.light.indexOf(s)]))).join('');
    history.pushState({},'',address(settings,rule));
    load();
  });
  panel.addEventListener('click',event=>{
    const a = event.target.closest('a');
    if (!a || a.id==='shareRule' || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    history.pushState({},'',a.href);
    load();
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  });
  window.addEventListener('popstate',load);
  load();
  if (location.hash==='#regulator') panel.scrollIntoView({block:'start'});
})();
