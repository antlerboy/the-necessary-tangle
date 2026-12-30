/* A view over the atlas. Overlaps never enter the assertion or prerequisite lists. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/dependency-model.js'));
  else root.TANGLE_NEIGHBOURHOODS = factory(root.TANGLE_DEPENDENCY_MODEL);
})(globalThis, function (dependency) {
  'use strict';
  const words = s => String(s || '').normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^\p{Letter}\p{Number}+]+/gu, ' ').trim();
  const withdrawn = new Set(['rejected', 'superseded', 'legacy_unresolved']);
  const background = new Set(['catalogues_resource', 'source_text_mentions', 'listed_in_bibliography',
    'associated_with', 'related_to', 'conceptually_related_to', 'legacy_association_unspecified',
    'discovered_via', 'part_of', 'includes', 'includes_in_synthesis', 'publishes_source_corpus']);
  const interpreted = e => /interpret|inferred|editorial_research_pass/.test(e.assertion_mode);
  const directed = e => e.directed === true || ['true', 'yes'].includes(e.directed);
  const kind = n => {
    if (['publication', 'corpus', 'source', 'collection', 'comparator_corpus'].includes(n.entity_type)) return 'works';
    if (['person', 'organisation'].includes(n.entity_type)) return 'people';
    if (['intervention_skill', 'method_or_methodology', 'practice', 'tool', 'technology'].includes(n.entity_type)) return 'methods';
    return 'ideas';
  };
  const lenses = {
    all: 'All connections', needs: 'Prerequisites', challenge: 'Disputes and limits', ideas: 'Ideas and influence',
    practice: 'Use and teaching', people: 'People and institutions', texts: 'Works and authorship', records: 'Listings and mentions'
  };
  // A repository copy and its publication record may have different access
  // conditions. Only offer a DOI for the actual document in this citation.
  function doiLink(source, passage) {
    if (!source?.url || !/^10\.\d{4,9}\/\S+$/i.test(source.doi || '')) return '';
    const address = (passage || source.url).split('#')[0];
    if (address !== source.url.split('#')[0] || /^https?:\/\/(?:dx\.)?doi\.org\//i.test(address)) return '';
    return 'https://doi.org/' + source.doi.split('/').map(encodeURIComponent).join('/');
  }
  function create(raw) {
    const base = dependency.create(raw);
    const { nodes, sources, evidence, canonical, strict, types } = base;
    const entries = [...nodes.values()];
    const labels = id => nodes.get(id).label;
    const alpha = (a, b) => labels(a).localeCompare(labels(b), 'en-GB') || a.localeCompare(b);
    const lens = e => {
      if (base.necessary(e)) return 'needs';
      const f = e.relation_family;
      if (background.has(e.relation_type) || ['legacy', 'provenance'].includes(f) ||
          e.claim_status === 'legacy_unverified') return 'records';
      if (f === 'contestation' || e.relation_type === 'contradicted_by') return 'challenge';
      if (['practice', 'practical', 'teaching'].includes(f) || e.relation_type === 'pedagogic_prerequisite') return 'practice';
      if (['human', 'institutional'].includes(f) || ['member_of', 'served_as_president_of', 'co_founded'].includes(e.relation_type)) return 'people';
      if (['documentary', 'evidence'].includes(f)) return 'texts';
      return 'ideas';
    };
    // Preserve documentary relationships in the reader. An index, citation list,
    // or evidence register alone must not generate intellectual neighbourhoods.
    const pattern = e => lens(e) !== 'records' && !withdrawn.has(e.claim_status) &&
      !['evidence', 'classification'].includes(e.relation_family) &&
      !['presents', 'offers_reading_route_to', 'reprints_work'].includes(e.relation_type);
    const proofs = e => e.evidence_ids.map(id => evidence.get(id)).filter(Boolean);
    const located = e => proofs(e).some(p => p.locator && (p.url || sources.get(p.source_id)?.url));
    const active = base.edges.filter(e => !withdrawn.has(e.claim_status));
    const peer = (key, e) => e.source === key ? e.target : e.source;
    const byId = () => new Map(entries.map(n => [n.id, new Map()]));
    const direct = byId(), neighbours = byId();
    const put = (table, id, other, e) => {
      const bucket = table.get(id);
      if (!bucket.has(other)) bucket.set(other, []);
      bucket.get(other).push(e);
    };
    for (const e of active) {
      for (const id of [e.source, e.target]) {
        put(direct, id, peer(id, e), e);
        if (pattern(e)) put(neighbours, id, peer(id, e), e);
      }
    }

    const searchIndex = entries.map(n => ({
      id: n.id, names: [n.label, ...n.aliases, n.member].filter(Boolean).map(words), description: words(n.definition),
      reading: words(n.reading)
    }));
    function search(q, except = '') {
      const query = words(q);
      if (!query) return [];
      const tokens = query.split(' ');
      function rank(row) {
        if (row.id === q.trim()) return -1;
        if (row.names[0] === query) return 0;
        if (row.names.includes(query)) return 1;
        if (row.names.some(n => n.startsWith(query))) return 2;
        if (row.names.some(n => n.includes(query))) return 3;
        if (tokens.every(t => row.names.some(n => n.includes(t)))) return 4;
        if (query.length > 3 && tokens.every(t => row.description.includes(t) || row.names.some(n => n.includes(t)))) return 5;
        if (query.length > 3 && tokens.every(t => row.reading.includes(t) || row.description.includes(t) || row.names.some(n => n.includes(t)))) return 6;
        return 7;
      }
      return searchIndex.filter(r => r.id !== except).map(r => ({id: r.id, rank: rank(r)}))
        .filter(r => r.rank < 7).sort((a, b) => a.rank - b.rank || alpha(a.id, b.id)).map(r => r.id);
    }
    function matches(e, focus, opt) {
      const other = nodes.get(peer(focus, e));
      if (opt.lens && opt.lens !== 'all' && lens(e) !== opt.lens) return false;
      if (opt.kind && kind(other) !== opt.kind) return false;
      if (opt.type && e.relation_type !== opt.type) return false;
      if (opt.direction === 'in' && (!directed(e) || e.target !== focus)) return false;
      if (opt.direction === 'out' && (!directed(e) || e.source !== focus)) return false;
      if (opt.direction === 'both' && directed(e)) return false;
      if (opt.basis === 'located' && !located(e)) return false;
      if (opt.basis === 'interpretation' && !interpreted(e)) return false;
      if (opt.basis === 'reported' && e.assertion_mode !== 'reported') return false;
      if (opt.basis === 'accepted' && e.claim_status !== 'accepted') return false;
      if (opt.q && words(opt.q)) {
        const text = words([other.label, ...other.aliases, e.relation_type, e.scope_conditions, e.plain_phrase,
          e.source_locator, ...e.source_ids.map(k => sources.get(k)?.title), ...proofs(e).map(p => p.locator)].join(' '));
        if (!words(opt.q).split(' ').every(token => text.includes(token))) return false;
      }
      return true;
    }

    // Once per neighbour. Give each kind of relationship a first turn on busy pages.
    // Neither the number of statements nor their order is a vote for their truth.
    const claimOrder = e => (lens(e) === 'records' ? 8 : 0) + (located(e) ? 0 : 2) + (interpreted(e) ? 1 : 0);
    const ordered = edges => [...edges].sort((a, b) => claimOrder(a) - claimOrder(b) || a.id.localeCompare(b.id));
    function list(id, opt = {}) {
      const buckets = new Map(Object.keys(lenses).map(k => [k, []]));
      const rows = [];
      for (const [other, statements] of direct.get(canonical(id)) || []) {
        const edges = ordered(statements.filter(e => matches(e, canonical(id), opt)));
        if (edges.length) buckets.get(lens(edges[0])).push({id: other, edges});
      }
      for (const items of buckets.values()) items.sort((a, b) =>
        claimOrder(a.edges[0]) - claimOrder(b.edges[0]) || alpha(a.id, b.id));
      const records = buckets.get('records');
      buckets.delete('records');
      for (let i = 0, max = Math.max(...[...buckets.values()].map(arr => arr.length)); i < max; i++) {
        for (const items of buckets.values()) if (items[i]) rows.push(items[i]);
      }
      rows.push(...records);
      return opt.sort === 'name' ? rows.sort((a, b) => alpha(a.id, b.id)) : rows;
    }

    function compare(a, b, opt = {}) {
      const left = neighbours.get(canonical(a)), right = neighbours.get(canonical(b)), shared = [];
      if (!left || !right || canonical(a) === canonical(b)) return { shared, between: [] };
      for (const [id, first] of left) {
        const second = right.get(id);
        if (!second || (opt.kind && kind(nodes.get(id)) !== opt.kind)) continue;
        if (opt.q && !first.some(e => matches(e, canonical(a), {q: opt.q})) &&
                     !second.some(e => matches(e, canonical(b), {q: opt.q}))) continue;
        shared.push({id, left: ordered(first), right: ordered(second)});
      }
      shared.sort((x, y) => (opt.sort === 'name' ? 0 : neighbours.get(x.id).size - neighbours.get(y.id).size)
        || alpha(x.id, y.id));
      return { shared, between: ordered(direct.get(canonical(a)).get(canonical(b)) || []) };
    }

    // A group of three must have a recorded relationship on all three sides.
    // Both sides touching the focus must survive the reader's current selection.
    function triangles(id, opt = {}) {
      const local = new Map();
      for (const {id: key, edges} of list(id, opt)) {
        const claims = edges.filter(pattern);
        if (claims.length) local.set(key, claims);
      }
      const groups = [];
      for (const [a, first] of local) {
        for (const [b, middle] of neighbours.get(a)) {
          if (!local.has(b) || alpha(a, b) >= 0) continue;
          const second = local.get(b);
          const rarity = neighbours.get(a).size * neighbours.get(b).size;
          const detail = [first, middle, second].filter(side => side.some(located)).length;
          groups.push({a, b, first, middle:ordered(middle), second, rarity, detail});
        }
      }
      return groups.sort((x,y) => (opt.sort === 'name' ? 0 : y.detail - x.detail || x.rarity - y.rarity) ||
        alpha(x.a,y.a) || alpha(x.b,y.b));
    }

    // Degree-discounted common neighbours, normalised for the size of both sets.
    // The score orders possible comparisons only. It has no role in graph traversal.
    function overlaps(key, opt = {}) {
      const table = opt.over === 'subject' ? routes : neighbours;
      const id = canonical(key), local = table.get(id), found = new Map();
      if (!local || local.size < 2) return [];
      for (const other of local.keys()) {
        const next = table.get(other);
        for (const end of next.keys()) {
          if (end === id) continue;
          if (!found.has(end)) found.set(end, {id: end, common: [], weight: 0});
          const r = found.get(end);
          r.common.push(other);
          r.weight += 1 / Math.log2(1 + next.size);
        }
      }
      const result = [...found.values()].filter(r => r.common.length > 1);
      for (const r of result) {
        r.weight /= Math.sqrt(local.size * table.get(r.id).size);
        r.common.sort((a, b) => table.get(a).size - table.get(b).size || alpha(a, b));
      }
      return result.sort((a, b) =>
        (opt.rank === 'number' ? b.common.length - a.common.length : 0) ||
        b.weight - a.weight || b.common.length - a.common.length || alpha(a.id, b.id));
    }
    // The path reader takes a narrower slice than the index of neighbours.
    // Membership, being credited together, and a common bibliography can be
    // read on the entry. None suffices for a step about the subject.
    const families = new Set(['conceptual', 'practice', 'practical', 'contestation',
      'teaching', 'historical', 'influence']);
    const eligible = e => pattern(e) && families.has(e.relation_family) &&
      !['received_award', 'cites', 'taught_in'].includes(e.relation_type) && located(e);
    const routes = byId();
    for (const e of active.filter(eligible)) {
      for (const id of [e.source, e.target]) put(routes, id, peer(id, e), e);
    }
    const attribution = e => ['asserted', 'source_explicit', 'source_exposition'].includes(e.assertion_mode);
    function steps(id, other, opt = {}) {
      return ordered((routes.get(id)?.get(other) || []).filter(e => {
        if (opt.flow === 'needs' && !base.necessary(e)) return false;
        if (['forward', 'needs'].includes(opt.flow) && (!directed(e) || e.source !== id)) return false;
        if (opt.basis === 'source' && !attribution(e)) return false;
        return true;
      }));
    }

    // The breadth-first pass from the destination gives an exact lower bound.
    // Only descend into prefixes that can still reach it. On one path an entry
    // may occur once and parallel claims always stay attached to the same step.
    function paths(from, to, opt = {}) {
      const start = canonical(from), end = canonical(to);
      const limit = Math.min(4, Math.max(1, Number(opt.limit) || 4));
      const omit = new Set((opt.omit || '').split('~').map(canonical));
      const via = canonical(opt.via || '');
      if (!routes.has(start) || !routes.has(end) || start === end || omit.has(start) || omit.has(end)) return [];
      const distances = new Map([[end, 0]]), queue = [end];
      const options = new Map();
      function linkSet(a, b) {
        if (!options.has(a)) options.set(a, new Map());
        const table = options.get(a);
        if (!table.has(b)) table.set(b, steps(a, b, opt));
        return table.get(b);
      }
      for (const id of queue) {
        const distance = distances.get(id) + 1;
        if (distance > limit || id === start) continue;
        for (const next of routes.get(id).keys()) {
          if (distances.has(next) || omit.has(next) || !linkSet(next, id).length) continue;
          distances.set(next, distance);
          queue.push(next);
        }
      }
      const found = [];
      function extend(ids, legs, weight, interpretations) {
        const id = ids.at(-1);
        if (id === end) {
          if (via && !ids.slice(1, -1).includes(via)) return;
          if (opt.basis === 'challenge' && !legs.some(list => list.some(e => lens(e) === 'challenge'))) return;
          found.push({ids, legs, weight, interpretations, key:ids.join('~')});
          return;
        }
        for (const next of routes.get(id).keys()) {
          if (!distances.has(next) || legs.length + 1 + distances.get(next) > limit || ids.includes(next)) continue;
          const list = linkSet(id, next);
          if (list.length) extend([...ids, next], [...legs, list],
            weight + (next === end ? 0 : routes.get(next).size),
            interpretations + Number(list.every(interpreted)));
        }
      }
      if (distances.has(start)) extend([start], [], 0, 0);
      return found.sort((a, b) => a.legs.length - b.legs.length || a.interpretations - b.interpretations ||
        a.weight - b.weight || a.key.localeCompare(b.key));
    }

    // A shared catalogue record or the same linked document on two steps
    // is a prompt to inspect provenance. It gives no independent second vote.
    // One article may be cited via a resolver on one leg and a university
    // manuscript on the other. Join only explicit identifiers or identical
    // document URLs, never similar titles, authors, hosts, or search strings.
    function documentId(p, src) {
      const address = (p.url || src.url).split('#')[0];
      const id = (p.url && src?.url && address !== src.url.split('#')[0]) ? '' : src?.doi;
      if (id) return 'doi:' + id.toLowerCase();
      const match = address.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.[^?]+)(?:\?.*)?$/i);
      if (match) {
        try {return 'doi:' + decodeURIComponent(match[1]).toLowerCase();} catch { /* leave a malformed URL intact */ }
      }
      return address;
    }
    function repeated(legs) {
      const sourcesByDocument = new Map();
      legs.forEach((edges, i) => {
        for (const e of edges) for (const p of proofs(e)) {
          const src = sources.get(p.source_id);
          const url = p.url || src?.url;
          if (!url || !p.locator) continue;
          const k = documentId(p, src);
          if (!sourcesByDocument.has(k)) sourcesByDocument.set(k, {
            title:src?.title || 'Source record', url, steps:new Set()
          });
          sourcesByDocument.get(k).steps.add(i+1);
        }
      });
      return [...sourcesByDocument.values()].filter(row=>row.steps.size > 1);
    }
    function pieces(members, links, without) {
      const unseen = new Set(members.filter(k=>k!==without)), sizes = [];
      while (unseen.size) {
        const start = unseen.values().next().value;
        unseen.delete(start);
        const seen = [start];
        for (const k of seen) {
          for (const {a,b} of links) {
            if (a!==k && b!==k) continue;
            const next = a===k ? b : a;
            if (unseen.delete(next)) seen.push(next);
          }
        }
        sizes.push(seen.length);
      }
      return sizes.sort((a,b)=>b-a);
    }

    // Remove the focus. Keep only located ties among its selected neighbours.
    // Isolated neighbours remain countable, without inventing a catch-all group.
    function clusters(focus, opt = {}) {
      const id = canonical(focus), omitted = new Set((opt.omit || '').split('~').map(canonical));
      const local = new Map(), separate = [], groups = [];
      for (const row of list(id, opt)) {
        const detail = row.edges.filter(eligible);
        if (!omitted.has(row.id) && detail.length) local.set(row.id, detail);
      }
      const seen = new Set();
      const allowed = e => opt.support !== 'source' || attribution(e);
      for (const [key,edges] of local) {
        const basis = edges.filter(allowed);
        if (basis.length) local.set(key,basis);
        else local.delete(key);
      }
      for (const first of local.keys()) {
        if (seen.has(first)) continue;
        const members = [first], links = [];
        seen.add(first);
        for (const a of members) {
          for (const [b, claims] of routes.get(a)) {
            if (!local.has(b)) continue;
            const basis = claims.filter(allowed);
            if (!basis.length) continue;
            if (a < b) links.push({a, b, edges:ordered(basis)});
            if (!seen.has(b)) {
              members.push(b);
              seen.add(b);
            }
          }
        }
        if (!links.length) { separate.push(first); continue; }
        const degree = new Map(members.map(k => [k, 0]));
        for (const {a, b} of links) {
          degree.set(a, degree.get(a) + 1);
          degree.set(b, degree.get(b) + 1);
        }
        members.sort((a,b) => degree.get(b) - degree.get(a) || alpha(a,b));
        links.sort((x,y) => alpha(x.a,y.a) || alpha(x.b,y.b));
        const cuts = new Map();
        for (const key of members) {
          if (degree.get(key)<2) continue;
          const parts = pieces(members,links,key);
          if (parts.length > 1) cuts.set(key,parts);
        }
        groups.push({members, degree, links, cuts});
      }
      groups.sort((x,y) => y.members.length - x.members.length || alpha(x.members[0], y.members[0]));
      return {local, groups, separate:separate.sort(alpha)};
    }

    return {nodes, sources, evidence, canonical, strict, types, labels, active, direct, neighbours, lens, pattern,
      routes, eligible, paths, steps, clusters, repeated, attribution,
      ordered, proofs, located, search, list, compare, overlaps, triangles};
  }
  return {create, words, lenses, kind, directed, interpreted, doiLink};
});
