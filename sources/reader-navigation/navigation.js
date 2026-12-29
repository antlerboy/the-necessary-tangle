  // These functions share the atlas router, canonical IDs and evidence inspector.
  function initNavigation() {
    const menu = $('otherRoutes');
    document.addEventListener('click', event => {
      if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
    });
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
    menu.addEventListener('focusout', event => {
      if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });

    const controls = document.querySelector('.map-controls');
    const basics = $('mapBasics');
    const options = document.createElement('details');
    options.id = 'mapOptions';
    options.innerHTML = '<summary>Filters, other maps, and paths</summary><div></div>';
    basics.append($('mapSearch').closest('.smart-search'), $('mapDepth').closest('label'));
    const more = options.lastElementChild;
    for (const child of [...controls.children]) if (child !== basics) more.append(child);
    more.append($('mapOrientationPanel'));
    controls.append(options);
    $('mapSearch').addEventListener('focus', event => event.target.select());
    const wrap = $('graphWrap');
    // The extended graph keeps its full entry and relationship list below the canvas.
    // Only the selected claim needs to travel inside the full-screen view.
    const label = document.createElement('a');
    label.id = 'focusDirect';
    label.textContent = 'Direct connections';
    $('mapFocusStatus').after(label);
    $('mapInspector').addEventListener('keydown', event => {
      if (event.key === 'Escape' && mapSelectedEdge) {
        event.stopPropagation();
        $('returnToMap')?.click();
      }
    });
    $('mapInspector').addEventListener('click', event => {
      if (!event.target.closest('#returnToMap') || !plainLeftClick(event)) return;
      event.preventDefault();
      const back = $('returnToMap').getAttribute('href');
      history.pushState(null, '', back);
      mapSelectedEdge = null;
      renderMap();
      wrap.focus({preventScroll: true});
    });

    for (const id of ['heroSearch', 'mapSearch']) {
      const input = $(id);
      const message = document.createElement('span');
      message.setAttribute('role', 'status');
      message.className = 'query-note';
      input.closest('.smart-search').append(message);
      const check = () => {
        const empty = input.value.trim() && !bestNode(input.value);
        message.textContent = empty ? 'No entry found. Try a shorter name or another spelling.' : '';
      };
      input.addEventListener('input', check);
      input.addEventListener('change', check);
    }
  }

  function showTopic() {
    const wanted = new URLSearchParams(location.hash.slice(1)).get('topic');
    const tabs = $$('#view-reading [data-topic]');
    const key = tabs.some(a => a.dataset.topic === wanted) ? wanted : 'ideas';
    tabs.forEach(a => {
      if (a.dataset.topic === key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    $$('#view-reading [data-shelf]').forEach(section => section.hidden = section.dataset.shelf !== key);
    if (wanted) requestAnimationFrame(() => {
      if (baseView === 'reading') document.querySelector('.subjects').scrollIntoView({block: 'start', behavior: 'instant'});
    });
  }

  function mapLayout() {
    const direct = $('mapDepth').value === '1';
    const route = new URLSearchParams(location.hash.slice(1));
    if (direct && route.get('view') === 'map' && !route.has('display')) {
      route.set('display', 'graph');
      history.replaceState(null, '', '#' + route.toString());
    }
    const view = $('view-map');
    const changed = !view.hasAttribute('data-scale') || direct !== (view.dataset.scale === 'direct');
    view.dataset.scale = direct ? 'direct' : 'network';
    if (changed) $('mapOptions').open = !direct;
    const guide = direct
      ? 'Choose a name to follow it. Choose a line or its wording to check the claim and its sources.'
      : 'Select a name to centre it, or a line to check its sources. Choose Direct connections for a closer look.';
    if ($('mapGuide').textContent !== guide) $('mapGuide').textContent = guide;
    const wrap = $('graphWrap');
    wrap.classList.toggle('has-evidence', Boolean(mapSelectedEdge));
    wrap.setAttribute('aria-label', direct ? 'Direct connections' : 'Interactive graph. Drag to pan. Use plus and minus to zoom.');
    const inspector = $('mapInspector');
    if (!mapSelectedEdge && inspector.parentElement === wrap) wrap.after(inspector);
    inspector.hidden = !mapSelectedEdge && direct;
    $('focusDirect').href = mapHref({focus:mapFocus,depth:'1',display:'graph'});
    if (!direct) $('directMap').replaceChildren();
    $('mapBasics').querySelector('.query-note').textContent = '';
    if (direct) drawDirectMap();
  }

  function drawDirectMap() {
    const focus = nodeById.get(mapFocus);
    if (!focus) return;
    const filter = $('mapFamily').value;
    const peer = edge => nodeById.get(edge.source === mapFocus ? edge.target : edge.source);
    const rank = edge => ['accepted', 'corroborated'].includes(edge.claim_status) ? 0 : 1;
    // Enumerate every matching statement. The overview's 80-node rendering
    // budget and the old inspector's 18-statement excerpt do not apply here.
    const rows = (edgesByNode.get(mapFocus) || [])
      .filter(edge => edgeInLayer(edge) && peer(edge)?.public_visibility === 'public'
        && (filter === 'all' || edge.relation_family === filter))
      .sort((a,b) => rank(a) - rank(b) || peer(a).label.localeCompare(peer(b).label) || a.id.localeCompare(b.id));
    const pageSize = 6;
    const selected = rows.findIndex(edge => edge.id === mapSelectedEdge);
    const requested = parseInt(new URLSearchParams(location.hash.slice(1)).get('page'), 10) || 1;
    const page = selected >= 0 ? Math.floor(selected / pageSize) + 1 :
      Math.max(1, Math.min(requested, Math.ceil(rows.length / pageSize)));
    const start = (page - 1) * pageSize;
    const slice = rows.slice(start, start + pageSize);
    const more = rows.length > pageSize;
    const links = slice.map(edge => {
      const next = peer(edge);
      const phrase = edge.plain_phrase || titleCase(edge.relation_type);
      const statement = [nodeById.get(edge.source).label, phrase, nodeById.get(edge.target).label].join(' ');
      const status = edge.public_review_label || publicStatusLabel(edge.claim_status);
      const selected = edge.id === mapSelectedEdge ? ' aria-current="true"' : '';
      return `<li>
        <a class="thread" href="${mapHref({edge:edge.id, page})}"${selected} aria-label="Check connection: ${esc(statement)}">
          <span class="line" aria-hidden="true"></span><span>${esc(statement)} <small>${esc(status)}</small></span>
        </a>
        <a class="destination" href="${mapHref({focus:next.id})}">${esc(next.label)}</a>
      </li>`;
    }).join('');
    const summary = more ? `${start + 1}–${start + slice.length} of ${rows.length} connections` :
      `${rows.length} direct connection${rows.length === 1 ? '' : 's'}`;
    const filtered = filter !== 'all' || !['all','substantive'].includes($('mapLayer').value);
    const broaden = mapHref({layer:'all', family:'all'});
    const moreTypes = $('mapLayer').value !== 'all' || filter !== 'all';
    const all = moreTypes ? `<a class="broaden" href="${broaden}">${filtered ? 'Clear filters' : 'Include works and sources'}</a>` : '';
    $('directMap').innerHTML = `<div class="branch">
      <div class="origin">
        <h2><a href="${internalHref('item', {id:mapFocus, from:'map'})}">${esc(focus.label)}</a></h2>
        <p>${summary}</p>${all}
        <a class="broaden" href="/neighbourhoods/?entry=${encodeURIComponent(mapFocus)}">Explore this neighbourhood</a>
      </div>
      ${rows.length ? `<ul>${links}</ul>` : '<p class="map-empty">No connections here with these settings. Open the entry to check its description and sources.</p>'}
    </div>
    ${more ? `<nav class="page-turn" aria-label="More direct connections">
      ${page > 1 ? `<a href="${mapHref({page:page-1})}">Previous connections</a>` : ''}
      ${start + pageSize < rows.length ? `<a href="${mapHref({page:page+1})}">Next connections</a>` : ''}
    </nav>` : ''}`;
  }

  function showEvidence() {
    const box = $('mapInspector');
    const wrap = $('graphWrap');
    wrap.classList.add('has-evidence');
    if (box.parentElement !== wrap) wrap.prepend(box);
    box.hidden = false;
    const close = document.createElement('a');
    close.id = 'returnToMap';
    const p = new URLSearchParams(mapHref().slice(1));
    const page = new URLSearchParams(location.hash.slice(1)).get('page');
    if (page) p.set('page', page);
    close.href = '#' + p.toString();
    close.textContent = 'Back to connections';
    box.prepend(close);
    box.querySelectorAll('a.entry-link').forEach(link => link.href = mapHref({focus:link.dataset.id}));
    box.scrollTop = 0;
    requestAnimationFrame(() => {
      if (!mapSelectedEdge || baseView !== 'map') return;
      box.focus({preventScroll:true});
      box.scrollIntoView({block:'start', behavior:'instant'});
    });
  }
