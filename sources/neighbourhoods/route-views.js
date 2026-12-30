'use strict';
/* Entry paths and the surviving ties after removing an entry. Both read the
 * same records as the main reader and return ordinary, shareable links. */
window.TANGLE_ROUTE_VIEWS = function ({model, api, esc, label, link, open, pair, href,
  number, many, claims, field, hidden, name}) {
  const flows = {'':'Either way', forward:'Follow arrows only', needs:'Prerequisite arrows only'};
  const bases = {'':'All located claims', source:'Source attributions only', challenge:'Include a dispute or limit'};
  const distances = {'1':'One step', '2':'Up to two steps', '3':'Up to three steps', '4':'Up to four steps'};
  const omitted = opt => opt.omit ? opt.omit.split('~') : [];
  function parse(params, opt, error) {
    const endpoints = [opt.entry, opt.compare];
    if (params.has('omit')) {
      const requested = params.get('omit').split('~');
      const ids = [...new Set(requested.map(model.canonical))].filter(k => model.nodes.has(k) && !endpoints.includes(k));
      if (ids.length !== requested.length) error.push('Only recognised intermediate entries can be left out.');
      if (ids.length) opt.omit = ids.join('~');
    }
    if (!opt.compare) {
      if (params.get('support') === 'source') opt.support = 'source';
      return;
    }
    for (const [key, choices] of Object.entries({flow:flows, basis:bases, limit:distances})) {
      const value = params.get(key);
      if (value && Object.hasOwn(choices, value)) opt[key] = value;
      else if (value) error.push('An unrecognised filter has been cleared.');
    }
    if (params.has('via')) {
      const key = model.canonical(params.get('via'));
      if (model.nodes.has(key) && !endpoints.includes(key) && !omitted(opt).includes(key)) opt.via = key;
      else error.push('The requested intermediate entry is unavailable or excluded.');
    }
    if (params.has('trail')) opt.trail = params.get('trail').split('~').map(model.canonical).join('~');
  }
  function remove(opt, key, text = 'Leave out') {
    const changed = {...opt, omit:[...omitted(opt),key].join('~'), trail:'', page:1};
    if (changed.via === key) delete changed.via;
    return `<a data-omit="${esc(key)}" aria-label="${text} ${label(key)}" href="${href(changed,'#results')}">${text}</a>`;
  }
  function restore(opt) {
    const ids = omitted(opt);
    if (!ids.length) return '';
    return `<div class="summary exclusions"><strong>Left out</strong> ${ids.map(k =>
      `<a data-restore="${esc(k)}" href="${href({...opt,trail:'',page:1,omit:ids.filter(v=>v!==k).join('~')},'#results')}">Restore ${label(k)}</a>`).join(' ')}
      ${ids.length > 1 ? `<a href="${href({...opt,trail:'',omit:'',page:1},'#results')}">Restore all</a>` : ''}</div>`;
  }

  const keyFor = (a,b) => 'claim-tie-' + [a,b].map(id=>encodeURIComponent(id).replaceAll('%','~')).join('--');
  // Retain a list for large groups and for readers who don't use a diagram.
  // Use the same letters on the diagram and its key. Position carries no weight.
  function picture(group, number) {
    const {members, degree, links} = group;
    if (members.length < 3 || members.length > 12) return '';
    const centre = degree.get(members[0]) === members.length-1 && links.length === members.length-1;
    // A tree walk generally keeps adjacent entries on the same arc of the circle.
    const ring = [];
    function walk(k) {
      if (ring.includes(k)) return;
      ring.push(k);
      for (const {a,b} of links) if (a===k || b===k) walk(a===k?b:a);
    }
    walk(members[0]);
    if (centre) ring.shift();
    const coords = new Map(ring.map((k,i)=>{
      const angle = i * 2 * Math.PI / ring.length;
      return [k,[132 + 107*Math.sin(angle),132 - 107*Math.cos(angle)]];
    }));
    if (centre) coords.set(members[0],[132,132]);
    const marker = 'tip-'+number;
    const chords = links.map(({a,b,edges})=>{
      const [x,y] = coords.get(a), [u,v] = coords.get(b), distance = Math.hypot(u-x,v-y);
      const dx=19*(u-x)/distance, dy=19*(v-y)/distance;
      const line = `M${x+dx} ${y+dy} L${u-dx} ${v-dy}`;
      const forward = edges.some(e=>api.directed(e) && e.source===a);
      const back = edges.some(e=>api.directed(e) && e.target===a);
      return `<a href="#${keyFor(a,b)}" aria-label="Check the link between ${label(a)} and ${label(b)}">
        <path class="hit" d="${line}" stroke="transparent" stroke-width="20"/>
        <path d="${line}" stroke="#85443f" stroke-width="1.7" ${forward?'marker-end="url(#'+marker+')"':''}
          ${back?'marker-start="url(#'+marker+')"':''}/></a>`;
    }).join('');
    const points = members.map((k,i)=>{
      const [x,y] = coords.get(k);
      return `<a href="${open(k)}" aria-label="${letter(i)} · ${label(k)}">
        <circle cx="${x}" cy="${y}" r="16"/><text x="${x}" y="${y+5}">${letter(i)}</text></a>`;
    }).join('');
    return `<div class="group-map"><svg viewBox="0 0 264 264" role="group" aria-label="Links in group ${number}">
       <defs><marker id="${marker}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto-start-reverse">
       <path d="M0 0 L6 3 L0 6 Z" fill="#85443f"/></marker></defs>${chords}${points}</svg>
       <p class="hint">Choose a line to read the claim. Arrows follow its direction.</p></div>`;
  }
  const letter = i => String.fromCharCode(65+i);
  function clusters(a, opt) {
    const {local, groups, separate} = model.clusters(a,opt);
    const member = (k, degree, i, cuts) => `<li data-member="${esc(k)}">
      <div>${i!=null ? `<b class="key">${letter(i)}</b> ` : ''}${link(k)}
        <small>${degree ? many(degree, 'link') : ''}${cuts ?
          ` · Without this entry ${cuts[0]===1 ? 'each of the others stands alone' : 'the others split into sets of '+cuts.join(' + ')}` : ''}</small></div>
      <div class="actions-row"><a href="${pair(a,k)}">Check link to focus</a>${remove(opt,k)}</div>
    </li>`;
    const items = groups.map((group,i) => {
      const {members, links, degree, cuts} = group;
      const diagram = picture(group,i+1);
      return `<article class="cluster" data-group="${i+1}">
        <p class="eyebrow">Group ${i+1} · ${many(members.length,'entry','entries')} · ${many(links.length,'linked pair')}</p>
        <h3>${label(members[0])} ${members.length===2 ? `and ${label(members[1])}` : `and ${members.length-1} others`}</h3>
        <div class="${diagram ? 'with-diagram' : ''}">${diagram}
        <ul class="members">${members.map((k,n) => member(k,degree.get(k),diagram?n:null,cuts.get(k))).join('')}</ul></div>
        <details class="connections"><summary>What holds this group together?</summary>
        ${links.map(({a,b,edges}) => `<div id="${keyFor(a,b)}" data-side tabindex="-1" class="inside" data-a="${esc(a)}" data-b="${esc(b)}">
          ${claims(edges,a)}<a href="${pair(a,b)}">Compare these neighbours</a></div>`).join('')}</details>
      </article>`;
    }).join('');
    return `<section id="results" tabindex="-1" aria-labelledby="result-count">
      <h2 id="result-count">${many(groups.length,'group')} among ${many(local.size,'neighbour')}</h2>
      <p>Set aside <em>${label(a)}</em>. Which of the remaining entries still connect to one another?
      Each group can be traversed using only these neighbours. Some pairs meet indirectly.</p>
      <p class="hint">Only links about the subject with a public passage count here. Your filters select neighbours. Links within each group can be of any eligible kind. Counts beside names show direct neighbours in that group. <a href="#approach">How this works</a></p>
      <nav aria-label="Evidence throughout each group" class="switch">
        <a href="${href({...opt,support:''},'#results')}" ${!opt.support?'aria-current="true"':''}>All located claims</a>
        <a href="${href({...opt,support:'source'},'#results')}" ${opt.support?'aria-current="true"':''}>Source attributions only</a></nav>
      ${opt.support ? '<p class="hint">This applies to links to the focus and to every link within the group. Reported positions and interpretations have been set aside.</p>' : ''}
      ${restore(opt)}
      ${items || `<p>No two of these neighbours have an eligible link to one another. <a href="${open(a)}">See all connections</a>.</p>`}
      ${separate.length ? `<details id="separate"><summary>${many(separate.length,'neighbour')} with no link to another in this selection</summary>
        <ul class="members">${separate.map(k => member(k,0)).join('')}</ul></details>` : ''}
      <p class="hint">Groups reflect the works covered and the questions asked. A different choice of links can split or join a group.</p>
    </section>`;
  }

  function repeated(row) {
    const items = model.repeated(row.legs);
    if (!items.length) return '';
    return `<details class="reuse"><summary>Which sources recur along the path?</summary>
      <p>The same web address or DOI appears on more than one step. Check whether one account is doing the work twice. Different addresses can also lead to the same work.</p>
      <ul class="sources">${items.map(r=>`<li><a href="${esc(r.url)}">${esc(r.title)}</a>
        · Steps ${[...r.steps].join(', ')}</li>`).join('')}</ul>
      <p class="hint">We ignore page fragments when matching addresses. A post and the paper it introduces can each recur.</p></details>`;
  }
  function trail(row, opt, rank, count) {
    const {ids, legs} = row;
    const element = (k,i) => {
      const mid = i > 0 && i < ids.length-1;
      const buttons = mid ? `<div class="actions-row">
        ${remove(opt,k)} ${opt.via === k ? '' : `<a data-via="${esc(k)}" href="${href({...opt,via:k,trail:'',page:1},'#results')}">Only paths through this entry</a>`}
        </div>` : '';
      const statement = legs[i];
      let detail = '';
      if (statement) {
        const edge = statement[0];
        const mixed = statement.some(e => api.directed(e) !== api.directed(edge) ||
          (api.directed(e) && e.source !== edge.source));
        const orientation = !api.directed(edge) ? 'Undirected link' : edge.source === k ? 'Read forwards' : 'Read in reverse';
        const glyph = !api.directed(edge) ? '—' : edge.source === k ? '↓' : '↑';
        detail = `<div class="step" data-from="${esc(k)}" data-to="${esc(ids[i+1])}">
          <span class="orientation"><span aria-hidden="true">${glyph}</span> ${orientation}${mixed ? ' · first statement only. Other statements differ in direction.' : ''}</span>
          ${claims(statement,k)}</div>`;
      }
      return `<li><div class="stop"><div class="eyebrow">${i===0 ? 'From' : mid ? 'Via' : 'To'} · ${esc(name(model.nodes.get(k).entity_type))}</div>
        <h3>${link(k)}</h3>${buttons}</div>${detail}</li>`;
    };
    return `<article id="path" tabindex="-1" data-trail="${esc(row.key)}">
      <div class="actions-row"><b>Path ${rank+1} · ${many(legs.length,'step')}</b>
      <a id="permalink" href="${href({...opt,trail:row.key,page:''},'#path')}">Link to this path</a>
      ${count>1?'<a href="#route-list">Other paths</a>':''}</div>
      ${repeated(row)}
      <ol class="itinerary">${ids.map(element).join('')}</ol>
      <p class="hint">${many(row.interpretations,'step')} supported only by interpretation.
      Intermediate entries have ${row.weight} eligible neighbours in total, counting each entry separately. <a href="#approach">How paths are ordered</a></p>
    </article>`;
  }
  function alternatives(rows, selected, opt) {
    const size = 6, last = Math.ceil(rows.length/size);
    const page = number(opt.page || Math.floor(selected/size)+1,last), start = (page-1)*size;
    const choice = (row,i) => {
      const middle = row.ids.slice(1,-1);
      return `<li><a ${selected===start+i ? 'aria-current="true"' : ''}
        href="${href({...opt,trail:row.key,page},'#path')}">
        <small>Path ${start+i+1} · ${many(row.legs.length,'step')}</small>
        ${middle.length ? 'Via '+middle.map(label).join(' · ') : 'Direct link'}</a></li>`;
    };
    return `<aside id="route-list" tabindex="-1" aria-label="Choose a path"><h3>Choose a path</h3>
      <ol>${rows.slice(start,start+size).map(choice).join('')}</ol>
      ${last>1 ? `<nav class="pager" aria-label="More paths">
        ${page>1 ? `<a rel="prev" href="${href({...opt,trail:rows[selected].key,page:page-1},'#route-list')}">Previous</a>` : ''}
        <span>${page} of ${last}</span>
        ${page<last ? `<a rel="next" href="${href({...opt,trail:rows[selected].key,page:page+1},'#route-list')}">Next</a>` : ''}
        </nav>` : ''}</aside>`;
  }
  function paths(a, b, opt) {
    const rows = model.paths(a,b,opt);
    const requested = opt.trail ? rows.findIndex(row=>row.key===opt.trail) : 0;
    const selected = Math.max(0,requested);
    const clear = {entry:a,compare:b,view:'paths'};
    const absent = [a,b].filter(k=>!model.routes.get(k).size);
    const reason = absent.length ? absent.map(k=>`No link about the subject with a located passage is available for ${link(k)}.`).join(' ') :
      'The selected entries may meet outside this range, or the atlas may lack a suitable passage. Try allowing more steps or changing the conditions.';
    const noPath = `<p>${reason}</p><p><a href="${pair(a,b)}">Check direct and shared connections</a> ·
      <a href="/#view=contribute&amp;entry=${encodeURIComponent(a)}">Suggest a missing connection</a></p>`;
    return `<div class="intro"><p class="eyebrow">Reading paths</p>
      <h1 class="pair">${link(a)} <span>to</span> ${link(b)}</h1>
      <nav aria-label="Compare entries"><a href="${pair(a,b)}">Compare neighbours</a>
        <a href="${href({...opt,entry:b,compare:a,trail:'',page:1})}">Swap entries</a>
        <a href="${open(a)}">End comparison</a><a href="#approach">How paths work</a></nav></div>
      <div id="filters" tabindex="-1"><form action="/neighbourhoods/#results" method="get" class="filter paths">
        ${Object.entries({...clear,omit:opt.omit,via:opt.via}).map(([k,v])=>hidden(k,v)).join('')}
        ${field('limit','Length',distances,opt.limit||'4')}
        ${field('flow','Direction',flows,opt.flow)}
        ${field('basis','Claims',bases,opt.basis)}
        <button type="submit">Find paths</button></form></div>
      <section id="results" tabindex="-1" aria-labelledby="result-count"><div class="pagination"><h2 id="result-count">${rows.length ? many(rows.length,'path') : 'No path in this selection'}</h2>
      <a class="hint" href="${href(clear,'#filters')}">Reset conditions</a></div>
      ${opt.via ? `<p class="summary">Through ${label(opt.via)} <a href="${href({...opt,via:'',trail:'',page:1},'#results')}">Remove this condition</a></p>` : ''}
      ${restore(opt)}
      ${requested<0 ? '<p role="status">The saved path is unavailable under these conditions. Any alternatives are shown below.</p>' : ''}
      ${rows.length ? `<p class="hint">Every step has a passage. Read each statement in its original direction. The path itself makes no claim about the two ends.</p>
      <div class="${rows.length>1 ? 'columns' : 'only'} paths">${trail(rows[selected],opt,selected,rows.length)}${rows.length>1 ? alternatives(rows,selected,opt) : ''}</div>` : noPath}</section>`;
  }
  return {paths, clusters, parse};
};
