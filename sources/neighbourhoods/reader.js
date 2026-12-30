/* Keep every entry, comparison, filter, and results page addressable by URL. */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const name = s => String(s || '').replace(/_/g, ' ');
  const many = (n, one, plural = one + 's') => `${n.toLocaleString('en-GB')} ${n === 1 ? one : plural}`;
  const number = (s, max) => Math.min(Math.max(1, parseInt(s, 10) || 1), Math.max(1, max));
  const query = args => new URLSearchParams(Object.entries(args).filter(([,v]) => v && v !== 'all')).toString();
  const href = (args, hash = '') => esc('?' + query(args) + hash);
  const open = id => href({entry: id});
  const pair = (a, b) => href({entry: a, compare: b});
  const entry = id => '/#view=item&amp;id=' + encodeURIComponent(id);
  const map = id => '/#view=map&amp;focus=' + encodeURIComponent(id) + '&amp;layer=all&amp;depth=1';
  const directions = {'':'Any direction', in:'Towards this entry', out:'From this entry', both:'Undirected only'};
  const bases = {'':'Any basis', located:'Linked passage', reported:'Reported position',
    interpretation:'Interpretation or inference', accepted:'Accepted statement'};
  const kinds = {'':'All kinds of entry', works:'Works and collections', people:'People and organisations',
    methods:'Methods, skills, and tools', ideas:'Concepts and traditions'};
  const reading = $('reading');
  const size = 6;
  let model, api, views;
  const label = id => esc(model.labels(id));
  const link = id => `<a href="${open(id)}">${label(id)}</a>`;
  const field = (key, title, options, value) => `<label>${title}<select name="${key}">${Object.entries(options)
    .map(([v, text]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  const hidden = (k, v) => v ? `<input type="hidden" name="${esc(k)}" value="${esc(v)}">` : '';
  const description = id => esc(model.nodes.get(id).definition);
  const asUrl = s => /^https?:\/\//i.test(s || '') ? esc(s) : '';
  function finder(box, except = '') {
    const other = !!except;
    const heading = other ? 'Compare or find a path' : 'Find an entry';
    const placeholder = other ? 'Try another entry' : 'Name, idea, or title';
    return `<form data-finder="${box}" class="finder" role="search" aria-label="${heading}">
      <label for="${box}">${heading}</label>
      <div class="input-row"><input type="search" autocomplete="off" id="${box}" placeholder="${placeholder}" aria-controls="${box}-list">
        <button type="submit">${other ? 'Compare' : 'Find'}</button></div>
      <div id="${box}-list" class="suggestions" hidden></div></form>`;
  }
  function searches(id) {
    const panel = $('searchArea');
    panel.innerHTML = finder('find') + (id ? finder('second', id) : '');
    panel.classList.toggle('double', !!id);
    for (const form of panel.querySelectorAll('form')) {
      const input = form.querySelector('input'), box = form.querySelector('.suggestions');
      const compare = input.id === 'second';
      const destination = to => compare ? pair(id, to) : open(to);
      function update() {
        const hits = model.search(input.value, compare ? id : '');
        const first = hits.slice(0, 8);
        box.hidden = !input.value.trim();
        box.innerHTML = first.length ? `<small role="status">${hits.length > 8 ? 'First eight of ' + hits.length + ' matches. Add a word to narrow the list.' : many(hits.length, 'match', 'matches')}</small>
          ${first.map(key => `<a href="${destination(key)}">${label(key)} <small>${esc(name(model.nodes.get(key).entity_type))}</small></a>`).join('')}` :
          '<p role="status">No match. Try another spelling or a shorter name.</p>';
        return first;
      }
      input.addEventListener('input', update);
      input.addEventListener('focus', () => { if (input.value) update(); });
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (update().length) box.querySelector('a').click();
        else input.focus();
      });
      form.addEventListener('keydown', event => {
        if (event.key === 'Escape') { input.focus(); box.hidden = true; return; }
        if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        if (box.hidden) update();
        const links = [input, ...box.querySelectorAll('a')];
        const pos = links.indexOf(document.activeElement);
        links[(pos + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length].focus();
      });
      form.addEventListener('focusout', event => {
        if (!form.contains(event.relatedTarget)) box.hidden = true;
      });
    }
  }
  function evidence(e) {
    const rows = [], shown = new Set();
    function cite(id, locator, url) {
      const src = model.sources.get(id);
      const title = esc(src?.title || 'Source record');
      const target = asUrl(url) || asUrl(src?.url);
      const source = target ? `<a href="${target}">${title}</a>` : title + ' (no public link)';
      const record = !shown.has(id) && api.doiLink(src,url);
      const alternate = record ? `<br><a class="doi" href="${esc(record)}">DOI ${esc(src.doi)}</a>` : '';
      rows.push(`<li>${source}${locator ? `<br><span>${esc(locator)}</span>` : ''}${alternate}</li>`);
      shown.add(id);
    }
    for (const p of model.proofs(e)) cite(p.source_id, p.locator, p.url);
    for (const id of e.source_ids) if (!shown.has(id)) cite(id, !model.proofs(e).length ? e.source_locator : '');
    if (!rows.length) return '<p>No public source is attached to this statement.</p>';
    return `<ul class="sources">${rows.join('')}</ul>`;
  }
  function claim(e, focus) {
    const phrase = e.plain_phrase || model.types.get(e.relation_type)?.plain_phrase || name(e.relation_type);
    const type = name(e.relation_type);
    const mode = e.assertion_mode === 'reported' ? 'Reported position' :
      api.interpreted(e) ? 'Interpretation' : name(e.assertion_mode);
    const status = [mode === 'asserted' ? 'Source attribution' : mode, name(e.claim_status)].filter(Boolean).join(' · ');
    const inspect = map(focus) + '&amp;display=graph&amp;edge=' + encodeURIComponent(e.id);
    const source = label(e.source), target = label(e.target);
    return `<div class="claim" data-claim="${esc(e.id)}">
      <p class="claim-line"><strong>${source}</strong> ${esc(phrase)} <strong>${target}</strong></p>
      <div class="qualifier">${esc(type)}${api.directed(e) ? '' : ' · undirected'} · ${esc(status)}</div>
      <details class="proof"><summary>Check the claim and sources</summary>
        ${e.scope_conditions ? `<p>${esc(e.scope_conditions)}</p>` : ''}
        ${e.public_review_label ? `<p class="review">${esc(e.public_review_label)}</p>` : ''}
        ${evidence(e)}<a class="map-link" href="${inspect}">Inspect on the map</a>
      </details></div>`;
  }
  function claims(edges, focus) {
    if (!edges.length) return '';
    const extra = edges.length - 1;
    return claim(edges[0], focus) + (extra ? `<details class="extra">
      <summary>${many(extra, 'more statement')} about this entry</summary>
      ${edges.slice(1).map(e => claim(e, focus)).join('')}</details>` : '');
  }
  function card(row, a, b) {
    const n = model.nodes.get(row.id);
    return `<article class="neighbour" data-neighbour="${esc(n.id)}">
      <p class="eyebrow">${esc(name(n.entity_type))}</p>
      <h3>${link(n.id)}</h3>
      ${b ? `<div class="sides"><div>${claims(row.left, a)}</div><div>${claims(row.right, b)}</div></div>` :
        claims(row.edges, a)}
      <div class="actions-row"><a href="${entry(n.id)}">Read entry</a>
      ${b ? '' : `<a href="${pair(a,n.id)}">Compare with focus</a>`}</div>
    </article>`;
  }
  // Keep a shared diagram link pointing to the same two neighbours across editions and sorts.
  const arrowKey = id => encodeURIComponent(id).replaceAll('%','~');
  const triangleId = row => 'arrow-' + arrowKey(row.a) + '--' + arrowKey(row.b);
  function triad(row, a) {
    const tag = triangleId(row);
    const line = (from, edges, coordinates, side) => {
      const marker = tag + '-' + side;
      const target = 'claim-' + marker;
      const forward = edges.some(e => api.directed(e) && e.source === from);
      const back = edges.some(e => api.directed(e) && e.target === from);
      return `<svg viewBox="0 0 100 36" preserveAspectRatio="none">
        <defs><marker id="${marker}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto-start-reverse"><path d="M0 0 L6 3 L0 6 Z" fill="#85443f"/></marker></defs>
        <a href="#${target}" aria-label="Inspect the link between ${label(from)} and ${label(edges[0].source === from ? edges[0].target : edges[0].source)}">
        <path class="hit" vector-effect="non-scaling-stroke" d="${coordinates}" stroke="transparent" stroke-width="23" fill="none"/>
        <path vector-effect="non-scaling-stroke" d="${coordinates}" stroke="#85443f" stroke-width="1.6" fill="none"
        ${forward ? 'marker-end="url(#' + marker + ')"' : ''}
        ${back ? 'marker-start="url(#' + marker + ')"' : ''}/></a></svg>`;
    };
    return `<article class="triad" data-left="${esc(row.a)}" data-right="${esc(row.b)}">
      <div class="sketch">
        <div class="top">${link(a)}</div>
        <div class="stems">${line(a,row.first,'M48 2 L23 34',1)}${line(a,row.second,'M52 2 L77 34',2)}</div>
        <div class="ends">${link(row.a)}${line(row.a,row.middle,'M4 18 L96 18',3)}${link(row.b)}</div>
      </div>
      <div><h3>How the neighbours connect</h3><div id="claim-${tag}-3" data-side tabindex="-1">${claims(row.middle,row.a)}</div>
      <details class="extra"><summary>Both links to ${label(a)}</summary>
        <div id="claim-${tag}-1" data-side tabindex="-1">${claims(row.first,a)}</div><div id="claim-${tag}-2" data-side tabindex="-1">${claims(row.second,a)}</div></details>
      <a href="${pair(row.a,row.b)}">Compare these neighbours</a></div></article>`;
  }
  function related(id, options) {
    const overlaps = model.overlaps(id, options);
    const subject = options.over === 'subject', numberFirst = options.rank === 'number';
    const table = subject ? model.routes : model.neighbours;
    const choice = (change,active,text) =>
      `<a href="${href({...options,...change,set:1},'#overlaps')}"${active?' aria-current="true"':''}>${text}</a>`;
    const pages = Math.ceil(overlaps.length / 4), page = number(options.set, pages);
    const shortlist = overlaps.slice((page - 1) * 4, page * 4);
    const suggestions = shortlist.map(row => {
      const common = row.common.slice(0, 2).map(label).join(' and ');
      const url = subject ? href({entry:id,compare:row.id,view:'paths',limit:2},'#results') : pair(id,row.id);
      const denominator = Math.sqrt(table.get(id).size * table.get(row.id).size);
      const degrees = row.common.map(k=>{
        const n = table.get(k).size;
        const share = 1 / (Math.log2(1+n) * denominator);
        return `<li>${label(k)} · ${many(n,'neighbour')} · adds ${share.toPrecision(3)}</li>`;
      }).join('');
      return `<li data-suggestion="${esc(row.id)}"><a href="${url}">${label(row.id)}</a>
        <small>${row.common.length} shared · ${common}${row.common.length > 2 ? ' and ' + (row.common.length - 2) + ' more' : ''}</small>
        <details class="weight"><summary>Why this comparison?</summary>
          <p>${label(id)} has ${many(table.get(id).size,'neighbour')} in this selection. ${label(row.id)} has ${table.get(row.id).size}. They share ${row.common.length}.</p>
          <ul>${degrees}</ul>
          <p>Weighted overlap ${row.weight.toPrecision(3)}. Figures are rounded. The fewer neighbours a shared entry has, the more it contributes. ${numberFirst?'Here the score only breaks ties.':''} <a href="#calculation">Calculation</a></p>
        </details></li>`;
    }).join('');

    return `<aside id="overlaps" tabindex="-1" aria-labelledby="also"><h2 id="also">Overlapping neighbourhoods</h2>
      <p>Suggestions use the whole entry. Each pair shares at least two distinct neighbours.</p>
      <nav aria-label="Connections for suggestions" class="switch">
        ${choice({over:''},!subject,'Include people and credits')}${choice({over:'subject'},subject,'Path links only')}</nav>
      <nav aria-label="Order of suggestions" class="switch">
        ${choice({rank:''},!numberFirst,'Weighted overlap')}${choice({rank:'number'},numberFirst,'Number shared')}</nav>
      <p class="hint">${subject?'Open a suggestion to inspect paths of up to two steps.':'Open a suggestion to compare both sets of claims.'}</p>
      ${overlaps.length ? `
        <ol>${suggestions}</ol>${pages > 1 ? `<nav class="pager" aria-label="Overlap suggestions">
          ${page > 1 ? `<a href="${href({...options,set:page-1},'#overlaps')}">Previous</a>` : ''}
          <span>${page} of ${pages}</span>
          ${page < pages ? `<a href="${href({...options,set:page+1},'#overlaps')}">Next</a>` : ''}</nav>` : ''}` :
      '<p>No other entry shares two eligible neighbours here. You can still choose a second entry above.</p>'}
      <p><a href="#approach">How does this work?</a></p></aside>`;
  }
  function chooser(a, opt) {
    const groups = Object.fromEntries(Object.keys(api.lenses).map(k => [k, new Set()]));
    for (const [other, edges] of model.direct.get(a)) {
      groups.all.add(other);
      for (const e of edges) groups[model.lens(e)].add(other);
    }
    const links = Object.entries(api.lenses).map(([key,title]) => {
      const count = groups[key].size;
      if (!count && key !== (opt.lens || 'all')) return '';
      const selected = key === (opt.lens || 'all');
      return `<a data-lens="${key}" href="${href({entry:a,lens:key},'#groups')}" ${selected ? 'aria-current="true"' : ''}>
        <span>${title}</span><b>${count}</b></a>`;
    }).join('');
    return `<section id="groups" tabindex="-1" aria-label="Groups of neighbours"><details ${matchMedia('(min-width: 631px)').matches ? 'open' : ''}><summary>Groups of neighbours</summary><nav class="lenses" aria-label="Choose a group">${links}</nav>
      <p class="hint">Each count is for the whole entry. Choosing a group clears other filters.</p></details></section>`;
  }
  function filters(a, b, opt) {
    const need = opt.lens === 'needs';
    const rows = model.list(a, {lens:opt.lens});
    const names = [...new Set(rows.flatMap(r => r.edges.map(e => e.relation_type)))].sort();
    const types = {'':'All relationships', ...Object.fromEntries(names.map(t => [t, name(t)]))};
    const sort = {'':opt.view === 'groups' ? 'Passages first' : b ? 'Less common first' : 'Mix groups', name:'A to Z'};
    const dir = need ? {'':'Both directions', in:'What this depends on', out:'What depends on this'} : directions;
    const summary = [kinds[opt.kind], need ? '' : dir[opt.direction], bases[opt.basis], name(opt.type), opt.q, sort[opt.sort]].filter(Boolean);
    const clear = {entry:a, compare:b, lens:opt.lens, view:opt.view};
    return `<div id="filters" tabindex="-1">
      ${need ? `<nav aria-label="Prerequisite directions" class="directions">
        <a href="${href({...clear,direction:'in'},'#groups')}" ${opt.direction === 'in' ? 'aria-current="true"' : ''}>What does this depend on?</a>
        <a href="${href({...clear,direction:'out'},'#groups')}" ${opt.direction === 'out' ? 'aria-current="true"' : ''}>What depends on this?</a>
        ${opt.direction ? `<a href="${href(clear,'#groups')}">Both directions</a>` : ''}
        <a href="/dependencies/?entry=${encodeURIComponent(a)}&amp;side=${opt.direction === 'out' ? 'dependents' : 'predecessors'}">Trace further</a></nav>` : ''}
      <details id="narrow"><summary>${b ? 'Filter shared entries' : 'More filters and sorting'}</summary>
      <form class="filter" action="/neighbourhoods/#filters" method="get">
        ${hidden('entry', a)}${hidden('compare', b)}${hidden('lens', opt.lens)}${hidden('view', opt.view)}${hidden('omit', opt.omit)}${hidden('support', opt.support)}${hidden('over',opt.over)}${hidden('rank',opt.rank)}
        ${field('kind','Neighbour',kinds,opt.kind)}
        ${b ? '' : field('direction', 'Direction', dir, opt.direction) + field('type', 'Relationship', types, opt.type) + field('basis','Evidence or status',bases,opt.basis)}
        ${field('sort', 'Order', sort, opt.sort)}
        <label class="terms">Find words in the connections or sources<input type="search" name="q" value="${esc(opt.q)}" placeholder="e.g. regulation"></label>
        <button type="submit">Apply filters</button></form></details>
      ${summary.length ? `<div class="summary">${esc(summary.join(' · '))} <a href="${href(clear,'#filters')}">Clear filters</a></div>` : ''}
      </div>`;
  }
  function results(a, b, options, rows) {
    const total = rows.length, pages = Math.ceil(total / size), page = number(options.page, pages);
    const start = (page - 1) * size, end = Math.min(start + size, total);
    const pager = pages < 2 ? '' : `<nav class="pager" aria-label="Results pages">
      ${page > 1 ? `<a rel="prev" href="${href({...options,page:page-1},'#results')}">Previous</a>` : ''}
      <span>Page ${page} of ${pages}</span>
      ${end < total ? `<a rel="next" href="${href({...options,page:page+1},'#results')}">Next</a>` : ''}</nav>`;
    const grouping = options.view === 'groups';
    const count = many(total,grouping ? 'connected pair' : b ? 'shared neighbour' : 'neighbour');
    const text = total ? (pages > 1 ? `${start+1}–${end} of ${count}` : count) :
      grouping ? 'No connected pair in this selection' : b ? 'No shared neighbours in this selection' : 'No neighbours in this selection';
    const reason = !model.direct.get(a).size ? 'The atlas has no current connection to another public entry here.' :
      grouping ? 'Every side needs a recorded link. Try clearing a filter or viewing individual neighbours.' :
      b ? 'A shared entry needs a recorded connection on each side. Listings and mentions are left out.' :
      'Try a wider group or clear the filters.';
    return `<section id="results" tabindex="-1" aria-labelledby="result-count"><div class="pagination">
      <h2 id="result-count">${text}</h2>${pager}</div>
      ${total ? rows.slice(start,end).map(r => grouping ? triad(r,a) : card(r,a,b)).join('') :
        `<p>${reason}</p><p><a href="${open(a)}">See the whole entry</a> · <a href="/#view=contribute&amp;entry=${encodeURIComponent(a)}">Suggest a connection</a></p>`}
      ${pager ? `<div class="pagination bottom"><a href="#filters">Filters</a>${pager.replace('Results pages','More results')}</div>` : ''}</section>`;
  }
  function single(a, opt) {
    const group = opt.lens ? api.lenses[opt.lens] : 'Neighbourhood';
    const n = model.nodes.get(a), rows = model.list(a, opt);
    const intro = description(a);
    const groupView = opt.view === 'groups', groups = model.triangles(a,opt);
    const clusterView = opt.view === 'clusters';
    const tabs = {...opt, omit:'', page:1};
    if (groupView && location.hash.startsWith('#claim-arrow-')) {
      const key = location.hash.slice('#claim-'.length).replace(/-[123]$/, '');
      const match = groups.findIndex(row => triangleId(row) === key);
      if (match >= 0) opt.page = Math.floor(match / size) + 1;
    }
    const switcher = groups.length || groupView || clusterView || model.routes.get(a).size ? `<nav aria-label="Neighbourhood view" class="switch">
      <a href="${href({...tabs,view:''},'#switch')}" ${opt.view ? '' : 'aria-current="true"'}>Individual neighbours (${rows.length})</a>
      <a href="${href({...tabs,view:'groups'},'#switch')}" ${groupView ? 'aria-current="true"' : ''}>Connected pairs (${groups.length})</a>
      <a href="${href({...tabs,view:'clusters'},'#switch')}" ${clusterView ? 'aria-current="true"' : ''}>Groups without the focus</a></nav>` : '';
    const help = groupView ? '<p>These neighbours are also linked to each other. Arrows show which way each statement runs. A plain line works both ways.</p>' : '';
    const list = clusterView ? views.clusters(a,opt) : results(a,'',opt,groupView ? groups : rows);
    const directory = n.member ? `<a href="/neighbourhoods/societies/?member=${encodeURIComponent(a)}">Organisation resources</a>` :
      a === 'organisation_ifsr' ? '<a href="/neighbourhoods/societies/">Find member resources</a>' : '';
    const game = ['concept_response_options','publication_lissack_control','concept_passive_buffer','concept_variety_measure',
      'concept_requisite_variety','person_w_ross_ashby','law_or_principle_law_of_requisite_variety'].includes(a)
      ? '<a href="/neighbourhoods/variety/">Try the compass exercise</a>' : '';
    const count = ['concept_multiple_overlap','concept_possible_links','law_or_principle_network_power_law','publication_roberts_disadvantage'].includes(a)
      ? '<a href="/neighbourhoods/counting/">Try the counting example</a>' : '';
    return `<div class="intro"><p class="eyebrow">${esc(group)} · ${esc(name(n.entity_type))}</p>
      <h1>${label(a)}</h1>${intro ? `<details class="definition" ${matchMedia('(min-width: 631px)').matches ? 'open' : ''}><summary>About this entry</summary><p>${intro}</p></details>` : ''}
      <nav aria-label="Open the focus elsewhere">
        <a href="#results">See results</a><a href="${entry(a)}">Read entry</a><a href="${map(a)}">Open map</a>
        <a href="#overlaps">Find overlaps</a>${directory}${count}${game}<a href="#starts">Other questions</a>
      </nav></div>
      ${!model.routes.get(a).size ? '<p class="hint">You can inspect the connections below. None yet has both a subject relationship and a public passage of the kind needed for a path. <a href="#approach">Which links count?</a></p>' : ''}
      ${chooser(a,opt)}${filters(a,'',opt)}
      <div id="switch" tabindex="-1">${switcher}${help}</div>
      ${groupView || clusterView ? list + related(a,opt) : `<div class="columns">${list}${related(a,opt)}</div>`}`;
  }
  function comparison(a, b, opt) {
    const pairData = model.compare(a,b,opt);
    return `<div class="intro"><p class="eyebrow">Compare neighbourhoods</p>
      <h1 class="pair">${link(a)} <span>and</span> ${link(b)}</h1>
      <p>Read both accounts of each shared neighbour. The two links can say quite different things.</p>
      <nav aria-label="Return to the focus"><a href="${open(a)}">End comparison</a>
        <a class="path-link" href="${href({entry:a,compare:b,view:'paths'})}">Find paths between these entries</a>
        <a href="${pair(b,a)}">Swap entries</a><a href="#results">Shared neighbours</a></nav></div>
      <section class="direct-pair"><h2>Direct connection</h2>
      ${pairData.between.length ? claims(pairData.between, a) : '<p>The atlas records no direct connection between these entries.</p>'}</section>
      ${filters(a,b,opt)}${results(a,b,opt,pairData.shared)}`;
  }
  function render() {
    const params = new URLSearchParams(location.search);
    const a = model.canonical(params.get('entry') || ''), b = model.canonical(params.get('compare') || '');
    const valid = model.nodes.has(a);
    searches(valid ? a : '');
    const errors = [];
    let content, title = 'Neighbourhoods';
    if (!valid) {
      if (a) errors.push('That entry isn’t public under this name. Try finding it above.');
      content = `<h1>Neighbourhoods</h1>
        <p class="lead">Choose any of the ${model.nodes.size.toLocaleString('en-GB')} entries to see what connects to it. Put two side by side to find where they meet, or follow paths between them.</p>
        <p class="hint" id="pathCoverage">${many([...model.routes.values()].filter(m=>m.size).length,'entry','entries')} have a link you can use in a path. Each step needs a public passage about the subject. <a href="#approach">Which links count?</a></p>`;
    } else {
      const other = model.nodes.has(b) && b !== a ? b : '';
      if (b && !other) errors.push(b === a ? 'Choose a different entry to compare.' : 'The second entry couldn’t be found.');
      title = model.labels(a) + (other ? ' and ' + model.labels(other) : '') + ' | Neighbourhoods';
      const options = {entry:a, compare:other};
      const isPath = other && params.get('view') === 'paths';
      const allow = isPath ? {} : {kind:Object.keys(kinds), sort:['name']};
      if (!other) Object.assign(allow, {lens:Object.keys(api.lenses), direction:Object.keys(directions), over:['subject'], rank:['number'],
        basis:Object.keys(bases), type:[...model.types.keys()]});
      for (const [key, choices] of Object.entries(allow)) {
        const v = params.get(key);
        if (v && v !== 'all' && choices.includes(v)) options[key] = v;
        else if (v && v !== 'all') errors.push('An unrecognised filter has been cleared.');
      }
      if (params.get('q')?.trim()) options.q = params.get('q').trim().slice(0,200);
      if (params.has('page')) options.page = number(params.get('page'),model.nodes.size);
      if (params.has('set')) options.set = number(params.get('set'),model.nodes.size);
      if (!other && params.get('view') === 'groups') options.view = 'groups';
      if (isPath || (!other && params.get('view') === 'clusters')) {
        options.view = params.get('view');
        views.parse(params, options, errors);
      }
      content = isPath ? views.paths(a,other,options) : other ? comparison(a,other,options) : single(a,options);
    }
    document.title = title + ' | The Necessary Tangle';
    reading.innerHTML = (errors.length ? `<p role="status">${esc([...new Set(errors)].join(' '))}</p>` : '') + content;
    reading.setAttribute('aria-busy','false');
    reading.querySelector('h1').tabIndex = -1;
    $('quickStarts').hidden = valid;
  }
  function position(focus) {
    reading.querySelectorAll('[data-side][aria-current]').forEach(side => side.removeAttribute('aria-current'));
    const hash = location.hash.slice(1);
    const target = hash && $(hash);
    if (target) {
      if (hash === 'approach') target.open = true;
      if (hash === 'calculation') $('approach').open = target.open = true;
      if (target.hasAttribute('data-side')) {
        target.setAttribute('aria-current','location');
        const section = target.closest('details');
        if (section) section.open = true;
        target.querySelector('.proof').open = true;
      }
      target.scrollIntoView();
      if (focus) target.focus({preventScroll:true});
    } else if (focus) {
      window.scrollTo(0,0);
      reading.querySelector('h1').focus({preventScroll:true});
    }
  }
  let current;
  function visit(to) {
    history.pushState({},'',to);
    current = location.search;
    render();
    position(true);
  }
  try {
    api = window.TANGLE_NEIGHBOURHOODS;
    const response = await fetch(document.body.dataset.network);
    if (!response.ok) throw new Error('The neighbourhood index is unavailable');
    const raw = await response.json();
    if (raw.release !== document.body.dataset.release) throw new Error('Reader and index editions differ');
    model = api.create(raw);
    views = window.TANGLE_ROUTE_VIEWS({model,api,esc,label,link,open,pair,href,number,many,claims,field,hidden,name});
    render();
    position(false);
    current = location.search;
    document.addEventListener('click', event => {
      const anchor = event.target.closest('a');
      if (!anchor || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.altKey || anchor.hasAttribute('target') || anchor.hasAttribute('download')) return;
      const dest = new URL(anchor.getAttribute('href'), location.href);
      if (dest.origin !== location.origin || dest.pathname !== location.pathname) return;
      if (anchor.getAttribute('href')?.startsWith('#')) {
        if (dest.hash.startsWith('#claim-arrow-') || dest.hash.startsWith('#claim-tie-')) {
          event.preventDefault();
          if (dest.hash !== location.hash) history.pushState({},'',dest);
          position(true);
        }
        if (dest.hash === '#approach') $('approach').open = true;
        if (dest.hash === '#calculation') $('approach').open = $('calculation').open = true;
        return;
      }
      event.preventDefault();
      visit(dest);
    });
    document.addEventListener('submit', event => {
      if (!event.target.matches('form.filter')) return;
      event.preventDefault();
      const args = Object.fromEntries(new FormData(event.target));
      visit('?' + query(args) + (args.view === 'paths' ? '#results' : '#filters'));
    });
    window.addEventListener('popstate', () => {
      if (location.search !== current) { render(); current = location.search; }
      position(false);
    });
    reading.addEventListener('toggle', e => {
      if (e.target.matches('.proof') && e.target.open) e.target.closest('article')?.classList.add('examined');
    }, true);
  } catch (error) {
    reading.setAttribute('aria-busy','false');
    reading.innerHTML = '<h1>Neighbourhoods</h1><p role="alert">The connections couldn’t be loaded. Try reloading or <a href="/entries/">browse the entries and sources</a>.</p>';
    console.error(error);
  }
})();
