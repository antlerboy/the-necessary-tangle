#!/usr/bin/env python3
"""Attach reading-level evidence to the public graph. Reversible after release 0.46."""
import argparse
import copy
import hashlib
import json
import re
import subprocess
import sys
from collections import defaultdict
from html import escape
from pathlib import Path

from apply_iteration_17 import enc, parse, edge_record, node_record
from apply_modelling_depth_46 import (ROOT, DOCS, ROWS, VALUES as BASE_VALUES, load, link, fingerprint,
                                     calculate_relational_depth, write_relational_document, graph_metrics,
                                     calculate, write, quality_result, readable, knowledge, page,
                                     replace_marked, history)
from build_syscoi_intake import render, write_json

SOURCE = ROOT / 'sources/syscoi'
PACKET = SOURCE / 'releases/0.47/relationships.json'
MARK = 'syscoi_relationships_47'
DATE = '2026-12-12'
RELEASE = '0.47'
VALUES = BASE_VALUES + ['syscoi_intake']


def restore(data):
    previous = data.pop(MARK, None)
    if not previous:
        return data
    for key, field in ROWS:
        originals = {row[field]: row for row in previous['originals'][key]}
        added = set(previous['added_ids'][key])
        data[key] = [copy.deepcopy(originals.get(row[field], row))
                     for row in data[key] if row[field] not in added]
    for key in VALUES:
        if key in previous['original_values']:
            data[key] = copy.deepcopy(previous['original_values'][key])
        else:
            data.pop(key, None)
    assert fingerprint(data) == previous['baseline_sha256'], '0.47 reversal drift'
    return data


def archive():
    older = {}
    for date in ('2026-10-07', '2026-10-18', '2026-10-24'):
        src = 'review.json' if date.endswith('07') else 'syscoi-review.json'
        for item in load(ROOT / 'sources' / ('update-' + date) / src)['posts']:
            older.setdefault(item['id'], item)
    return older


def substantive(e):
    return (e['relation_type'] not in ('catalogues_resource', 'related_to', 'associated_with',
                                       'conceptually_related_to', 'legacy_association_unspecified')
            and e['relation_family'] not in ('documentary', 'legacy', 'classification', 'evidence'))


def post_sid(k):
    return 'src_syscoi_post_' + str(k)


def apply_packet(data, packet):
    data = restore(copy.deepcopy(data))
    baseline = copy.deepcopy(data)
    assert data['meta']['release'] == '0.46'
    assert packet['release'] == RELEASE
    current = {p['post_id']: p for p in data['syscoi_intake']['posts']}
    decisions = {p['post_id']: p for p in packet['posts']}
    assert len(decisions) == len(packet['posts']) and current.keys() == decisions.keys(), 'Reconcile every SysCoI item'
    assert len(set(packet['cohort'])) == 22 and set(packet['cohort']) <= current.keys()
    older = archive()
    index = {key: {row[field]: row for row in data[key]} for key, field in ROWS}
    types = {row['relation_type']: row for row in data['relation_types']}

    def add(table, item):
        assert item['id'] not in index[table], item['id']
        index[table][item['id']] = item
        data[table].append(item)

    def public(i):
        return (i in index['nodes'] and index['nodes'][i]['public_visibility'] == 'public'
                and data.get('canonical_redirects', {}).get(i, i) == i)

    def attached(i, rows):
        return [e['id'] for e in rows if i in (e['source'], e['target']) and substantive(e)]

    source_ids = defaultdict(set)
    for k, d in decisions.items():
        assert current[k]['content_sha256'] == d['content_sha256'], f'Read revised post {k} before reusing its evidence'
        assert bool(d.get('atlas_id')) != bool(d.get('pending')), k
        if 'atlas_id' in d:
            source_ids[d['atlas_id']].add(post_sid(k))
    for incoming in packet['edges']:
        for end in (incoming['source'], incoming['target']):
            source_ids[end].update(post_sid(x['post_id']) for x in incoming['passages'])
    for item in packet['nodes']:
        i = item['id']
        seed = hashlib.sha256(i.encode()).digest()
        # Keep original coordinates fixed. Provide reproducible starting points for new nodes.
        x, y = [round(.14 + .72 * int.from_bytes(seed[b:b+3], 'big') / 16777216, 6) for b in (0, 3)]
        sids = sorted(source_ids[i])
        assert sids and set(sids) <= index['sources'].keys(), i
        node = node_record(i, item['label'], item['entity_type'], item['description'], sids, x, y,
                           ['syscoi'], level='described')
        node.update(status='candidate', review_status='research_pass_needs_editor',
                    reviewed_by='', reviewed_at='', set_tags=enc(['systems', 'syscoi']),
                    connection_pass=MARK, inclusion_reason=MARK)
        add('nodes', node)
        assert public(i)
    by_post = defaultdict(list)
    triples = set()
    for incoming in packet['edges']:
        a, b = incoming['source'], incoming['target']
        assert public(a) and public(b) and a != b, (a, b)
        eid, typ = incoming['id'], incoming['relation_type']
        family = types[typ]['relation_family']
        directed = str(types[typ]['directed']).lower()
        assert directed in ('true', 'false')
        pair = (a, b) if directed == 'true' else tuple(sorted([a, b]))
        mode = incoming['assertion_mode']
        assert mode in ('interpreted', 'asserted')
        assert typ not in ('catalogues_resource', 'related_to', 'conceptually_related_to', 'associated_with')
        assert len(incoming['scope_conditions'].split()) >= 10 and incoming['plain_phrase'].strip(), eid
        sids, evids, locators = [], [], []
        for ref in incoming['passages']:
            k, loc = ref['post_id'], ref['locator']
            sid, evid = post_sid(k), 'ev_' + eid + '_' + str(k)
            assert k in current or k in older
            assert sid in index['sources'] and sid not in sids and loc.strip(), (sid, eid)
            assert re.match(r'https?://', ref['url']) and ref['url'] == ref['url'].strip()
            assert (pair, typ, k) not in triples, (pair, typ, k)
            triples.add((pair, typ, k))
            sids.append(sid)
            evids.append(evid)
            locators.append(str(k) + ' · ' + loc)
            add('evidence', dict(id=evid, source_id=sid, locator=loc, url=ref['url'],
                                 excerpt_or_summary=incoming['scope_conditions'],
                                 content_hash=current.get(k, {}).get('content_sha256', ''),
                                 evidence_type='located_public_reading', assertion_mode=mode,
                                 quality_tier='C', public_evidence_status='public',
                                 licence='Original paraphrase. Source terms apply.',
                                 review_status='research_pass_needs_editor', connection_pass=MARK))
            by_post[k].append(eid)
        assert sids
        label = 'Editorial comparison' if mode == 'interpreted' else 'Source attribution'
        row = edge_record(eid, a, b, typ, family, incoming['plain_phrase'], sids,
                          ' · '.join(locators), incoming['scope_conditions'], status='candidate',
                          mode=mode, confidence='not quantified', review_label=label + ', awaiting review')
        row.update(directed=directed, evidence_ids=enc(evids), connection_pass=MARK)
        add('edges', row)
    intake = data['syscoi_intake']
    intake.update(schema_version=2, graph_release=RELEASE, atlas_nodes_added=len(packet['nodes']),
                  graph_edges_added=len(packet['edges']), relationship_packet_sha256=fingerprint(packet))
    for k, post in current.items():
        decision = decisions[k]
        i, eids = decision.get('atlas_id'), by_post[k]
        if i:
            assert public(i) and any(e in eids for e in attached(i, data['edges'])), ('No substantive connection', k)
        else:
            assert k not in packet['cohort'] and not eids and len(decision['pending']) > 35, k
        post.update(atlas_id=i, edge_ids=eids, integration='connected' if i else 'pending',
                    pending=decision.get('pending', ''),
                    evidence_ids=['ev_' + eid + '_' + str(k) for eid in eids])
    for resource in intake['resources']:
        resource['atlas_ids'] = sorted({current[k]['atlas_id'] for k in resource['post_ids'] if current[k]['atlas_id']})
        resource['edge_ids'] = sorted({eid for k in resource['post_ids'] for eid in by_post[k]})
    follow_up = {
        28818: 'The travel notice offers two workshops. Check the programme and connect the workshop descriptions directly.',
        28846: 'The surviving title is a LinkedIn URL. Recover the text before attributing an argument to Luke Craven.',
        28850: 'The newsletter index gives a title and strapline. Read the article to identify the example McAra uses.',
        29033: 'Only the series title and link are available. Locate the author’s account of how practice changes.',
        29130: 'The series links to episode 95. Individual guests’ views need episode references.',
        29134: 'A call for proposals records an invitation. Check the published programme for relevant sessions.',
        29283: 'The issue index lists the essay. Locate its example of inference before connecting a particular claim.',
    }
    results = []
    for k, item in sorted(older.items()):
        i = 'publication_syscoi_post_' + str(k)
        entry = public(i)
        before = attached(i, baseline['edges']) if entry else []
        after = attached(i, data['edges']) if entry else []
        state = ('existing route' if not entry else 'already connected' if before else
                 'connected here' if after else 'needs reading')
        results.append(dict(post_id=k, post_url=item['url'], title=item['title'], atlas_id=i if entry else None,
                            before=before, after=after, status=state,
                            note=item.get('summary', '') if not entry else
                            follow_up.get(k, 'Check the source beyond the discovery notice.') if not after else ''))
    audit = dict(release=RELEASE, earlier=results, intake_count=len(current),
                 connected=sum(bool(p['atlas_id']) for p in current.values()),
                 pending=[k for k, p in current.items() if not p['atlas_id']],
                 cohort={str(k): by_post[k] for k in packet['cohort']},
                 counts={s: sum(r['status'] == s for r in results) for s in
                         ['existing route', 'already connected', 'connected here', 'needs reading']})
    audit['continuous_work_count'] = len({p['atlas_id'] for p in current.values() if p['atlas_id']})
    audit['continuous_edge_count'] = len({e for p in current.values() for e in p['edge_ids']})
    audit['cohort_edge_count'] = len({e for k in packet['cohort'] for e in by_post[k]})
    audit['cohort_work_count'] = len({current[k]['atlas_id'] for k in packet['cohort']})
    intake['audit'] = audit
    data['relational_depth'] = calculate_relational_depth(data)
    data['relational_depth'].update(release=RELEASE, generated=DATE)
    data['graph_snapshot'] = calculate(data)
    metrics = graph_metrics(data)
    aggregate = data['relational_depth']['aggregate']
    public_ids = {n['id'] for n in data['nodes'] if n.get('public_visibility') == 'public'
                  and data.get('canonical_redirects', {}).get(n['id'], n['id']) == n['id']}
    data['meta'].update(
        release=RELEASE, generated=DATE, iteration_focus=packet['title'],
        release_digest_url='https://transduction.systems' + packet['release_route'],
        release_note='The SysCoI reading list links passages to atlas entries and distinguishes editorial comparisons from attributions.',
        node_count=len(data['nodes']), edge_count=len(data['edges']), source_count=len(data['sources']),
        evidence_count=len(data['evidence']), claim_count=len(data['claims']), journey_count=len(data['journeys']),
        profile_count=len({p['node_id'] for p in data['profiles']} & public_ids),
        public_entry_count=len(public_ids), surprise_me_eligible_count=len(public_ids),
        reader_connected_entry_count=aggregate['reader_connected_entries'],
        semantic_connected_entry_count=aggregate['semantic_connected_entries'],
        unconnected_entry_count=aggregate['connection_bands'].get('unconnected', 0),
        rich_entry_count=aggregate['connection_bands'].get('rich', 0),
        developing_entry_count=aggregate['connection_bands'].get('developing', 0),
        thin_entry_count=aggregate['connection_bands'].get('thin', 0),
        typed_edge_count=metrics['typed_edges'], substantive_edge_count=metrics['substantive_edges'],
        semantic_gap_entry_count=len(public_ids) - aggregate['semantic_connected_entries'],
        public_link_source_count=sum(s.get('public_link_status') == 'public_link' for s in data['sources']),
        no_public_link_source_count=sum(s.get('public_link_status') == 'no_public_link' for s in data['sources']))
    originals, added_ids = {}, {}
    for key, field in ROWS:
        before = {row[field]: row for row in baseline[key]}
        now = {row[field]: row for row in data[key]}
        assert set(before) <= set(now), 'Historical identities must not be deleted'
        originals[key] = [row for row in baseline[key] if row != now[row[field]]]
        added_ids[key] = [row[field] for row in data[key] if row[field] not in before]
    data[MARK] = dict(date=DATE, cohort=packet['cohort'], originals=originals, added_ids=added_ids,
                     original_values={key: baseline[key] for key in VALUES if key in baseline},
                     baseline_sha256=fingerprint(baseline),
                     counts={key: len(ids) for key, ids in added_ids.items()},
                     source_packet='sources/syscoi/relationships.json',
                     human_editorial_acceptance_changed=False)
    return data


def render_connections(data, intake, manifest=None):
    nodes = {n['id']: n for n in data['nodes']}
    edges = {e['id']: e for e in data['edges']}
    evidence = {e['id']: e for e in data['evidence']}
    posts = {p['post_id']: p for p in intake['posts']}

    def atlas(i):
        return link('/#view=item&id=' + i, nodes[i]['label'])

    def expand(match):
        keys = [int(value) for value in re.findall(r'<span id="post-(\d+)"></span>', match[0])]
        assert keys
        out = ''
        for k in keys:
            p = posts[k]
            out += f'<section id="connections-{k}">'
            if not p['atlas_id']:
                out += '<h3>Further reading needed</h3><p>' + escape(p['pending']) + '</p></section>'
                continue
            i = p['atlas_id']
            out += '<h3>In the atlas</h3><p>' + atlas(i) + ' · ' + link('/#view=map&focus=' + i, 'Explore the map') + '</p>'
            if data.get('neighbourhoods_58'):
                out += '<p>' + link('/neighbourhoods/?entry=' + i, 'Explore this reading’s neighbourhood') + '</p>'
            for eid in p['edge_ids']:
                e = edges[eid]
                out += f'<div data-edge="{eid}"><p>' + atlas(e['source']) + ' ' + escape(e['plain_phrase']) + ' ' + atlas(e['target']) + '</p>'
                out += '<p>' + escape(e['scope_conditions']) + '</p><p><small>' + escape(e['public_review_label']) + ' · '
                out += ' · '.join(link(evidence[v]['url'], evidence[v]['locator']) for v in parse(e['evidence_ids']))
                out += '</small></p></div>'
            out += '</section>'
        return match[0][:-10] + out + '</article>'

    html = render(manifest if manifest is not None else load(PACKET.with_name('intake.json')), intake, data)
    html = html.replace('They point to ' + str(intake['resource_count']) + ' works.',
                        'They give ' + str(intake['resource_count']) + ' reading links. Several may refer to passages in one work.')
    html = re.sub(r'<article class="syscoi-resource">.*?</article>', expand, html, flags=re.S)
    note = ('<p>Each reading links to the relevant parts of the atlas. Follow a connection to see what the author says, '
            'or where an editor suggests a comparison. ' + link('/updates/2026-12-12-syscoi/', 'Try four examples')
            + ' · ' + link('audit.json', 'Download the checks on earlier intakes (JSON)') + '</p>')
    if data.get('neighbourhoods_59'):
        note += ('<p>How do we know whether a repair is complete? ' +
                 link('/neighbourhoods/?entry=publication_tees_valuation&compare=concept_algedonic_chile&view=paths',
                      'Follow the readings from housing to alerts in Chile') + '.</p>')
        for row in intake['audit']['earlier']:
            if row.get('reading_route'):
                route = edges[row['reading_route']]
                note += ('<details><summary>Earlier notice · ' + escape(row['title']) + '</summary><p>' +
                         link(row['post_url'], 'Original notice') + ' · ' +
                         link('/neighbourhoods/?entry=' + route['source'], 'Follow the invitation') + ' · ' +
                         link('/neighbourhoods/?entry=' + route['target'], 'Examine the session descriptions') +
                         '</p><p>' + escape(route['scope_conditions']) + '</p></details>')
    html = html.replace('<article class="syscoi-resource">', note + '<article class="syscoi-resource">', 1)
    return html.replace('</head>', '<style>article.syscoi-resource{overflow-wrap:anywhere} .syscoi-resource [data-edge]{border-left:.2rem solid currentColor;padding-left:1rem;margin:1.2rem 0} .syscoi-resource [data-edge] p{margin:.45rem 0}</style></head>', 1)


def preserve_titles(reverse=False):
    # The legacy prose formatter also rewrote cited titles after navigation.
    path = DOCS / 'assets/reader-punctuation.js'
    if reverse and not path.exists():
        return
    original = 'script,style,textarea,input,code,pre'
    protected = original + ',#drawerBody .entry-head h1,.source-card h3,a.entry-link'
    js = path.read_text(encoding='utf-8')
    if reverse:
        js = js.replace(protected, original)
    elif protected not in js:
        assert js.count(original) == 1, 'Review the reader punctuation rules'
        js = js.replace(original, protected)
    path.write_text(js, encoding='utf-8')


def release_outputs(data, packet):
    preserve_titles()
    intake = data['syscoi_intake']
    audit = intake['audit']
    destination = DOCS / 'library/syscoi'
    write_json(destination / 'intake.json', dict(intake, observed_posts=load(PACKET.with_name('intake.json'))['posts']))
    write_json(destination / 'audit.json', audit)
    (destination / 'index.html').write_text(render_connections(data, intake), encoding='utf-8')
    path = DOCS / 'library/catalogue.json'
    catalogue = load(path)
    posts = {p['post_id']: p for p in intake['posts']}
    for row in catalogue['records']:
        matches = [posts[k] for k in row.get('syscoi_post_ids', []) if k in posts]
        if not matches:
            continue
        work_ids = sorted({r['atlas_id'] for r in matches if r['atlas_id']})
        if len(work_ids) == 1 and not row.get('atlas_id'):
            row['atlas_id'] = work_ids[0]
        row['syscoi_edge_ids'] = sorted({i for r in matches for i in r['edge_ids']})
    path.write_text(json.dumps(catalogue, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    summary = ('What could a pond full of organisms tell you about a factory? Follow Stafford Beer’s experiment '
               'from the tank to the question of what a controller can change. This edition adds '
               f'{len(packet["nodes"])} entries and {len(packet["edges"])} connections to the atlas.')
    edition = dict(reader_release=RELEASE, graph_release=RELEASE, date=DATE, title=packet['title'],
                   reading_url=packet['route'], release_url=packet['release_route'], summary=summary)
    write_json(DOCS / 'reader-edition.json', edition)
    update = DOCS / packet['release_route'].strip('/')
    update.mkdir(parents=True, exist_ok=True)

    def reading(k, label):
        return link('/library/syscoi/#post-' + str(k), label)

    body = ('<p>Release 0.47 · 12 December 2026</p><p>' + escape(summary) + '</p>'
            '<h2>A factory and a pond</h2><p>' + reading(29664, 'Beer tried several ways of coupling living organisms to signals from outside.')
            + ' Suppose the organisms respond to light. How would a change in the tank alter the way the factory ran? Try the '
            + reading(29607, 'example of steering a kayak') + ' before returning to the proposal.</p>'
            '<h2>Who takes the notice down?</h2><p>People waiting in a public building have time to read a notice about a job. '
            'Who takes it down when somebody gets the job? ' + reading(29724, 'David Ing’s question about service design')
            + ' takes us back to Christopher Alexander and his colleagues. Which parts of the arrangement would you copy elsewhere?</p>'
            '<h2>Who can act on what they learn?</h2><p>Read the account of ' + reading(29551, 'work in Lochaber')
            + ' alongside ' + reading(29546, 'a fictional leadership programme') + '. Find the first decision the participants would have to refer to somebody else.</p>'
            '<h2>How do you know what you’ve seen?</h2><p>Start with ' + reading(29617, 'Freud’s diagram of two possible paths')
            + ', then follow his discussion of ' + reading(29759, 'recognising another person’s movement or pain')
            + '. The selections share one entry for the 1895 manuscript. Each has its own reference to the translation.</p>'
            '<h2>Reading the connections</h2><p>The atlas distinguishes what a source says from a comparison made here. '
            'The connections are open to editorial review. A comparison between two authors says nothing by itself about whether either had read the other.</p>'
            '<p>The 22 posts added on 12 December cover ' + str(audit['cohort_work_count']) + ' works and have '
            + str(audit['cohort_edge_count']) + ' distinct connections. Across the continuous list, '
            + str(audit['connected']) + ' of ' + str(audit['intake_count']) + ' posts have connections to the atlas. They cover ' + str(audit['continuous_work_count']) + ' works. '
            + link(packet['route'], 'Read the whole list') + '.</p>')
    labels = {p['post_id']: p['title'] for p in load(PACKET.with_name('intake.json'))['posts']}
    body += '<details><summary>Read the 22 additions</summary><ul>'
    for k in packet['cohort']:
        body += '<li>' + reading(k, labels[k]) + '</li>'
    body += '</ul></details>'
    for k in audit['pending']:
        body += '<p>' + reading(k, 'Post ' + str(k)) + ' · ' + escape(posts[k]['pending']) + '</p>'
    body += ('<h2>Earlier intakes</h2><p>We checked the October lists for connections beyond membership of a collection. '
             'Posts already covered by another reading route are counted separately. Some October posts also appear in the continuous list after a revision.</p>')
    for status, count in audit['counts'].items():
        body += '<details><summary>' + escape(status.capitalize()) + ' (' + str(count) + ')</summary><ul>'
        for row in audit['earlier']:
            if row['status'] != status:
                continue
            body += '<li>' + link(row['post_url'], row['title'])
            if row['atlas_id']:
                body += ' · ' + link('/#view=item&id=' + row['atlas_id'], 'Atlas entry')
            if row['note']:
                body += ' · ' + escape(row['note'])
            body += '</li>'
        body += '</ul></details>'
    body += '<p>' + link('/library/syscoi/audit.json', 'Download the check by post and connection (JSON)') + '</p>'
    html = page(packet['title'], summary, packet['release_route'], body, RELEASE)
    (update / 'index.html').write_text(html.replace('</head>', '<style>main{overflow-wrap:anywhere}</style></head>'), encoding='utf-8')
    replace_marked(DOCS / 'updates/index.html', '<section><h2>' + link(packet['release_route'], 'Release 0.47 · ' + packet['title']) + '</h2><p>' + escape(summary) + '</p></section>', '<main>\n', marker=MARK)
    home = DOCS / 'index.html'
    card = '<section class="resource-pathways" id="syscoiConnections"><h2>' + link(packet['release_route'], packet['title']) + '</h2><p>What might connect a factory, a pond, and a kayak? ' + link(packet['route'], 'New reading from SysCoI') + '</p></section>'
    replace_marked(home, card, '<!-- readable-atlas-20261105 -->', before=True, marker=MARK)
    text = home.read_text(encoding='utf-8')
    text = re.sub(r'<a id="releaseBadge"[^>]*>Release [^<]+</a>', '<a id="releaseBadge" data-reader-release="0.47" href="/versions/" aria-label="Version history, current release 0.47">Release 0.47</a>', text, count=1)
    text = re.sub(r'assets/public-data.js\?v=[^"\s]+', 'assets/public-data.js?v=0.47-syscoi-20261212', text)
    text = re.sub(r'assets/app.js\?v=[^"\s]+', 'assets/app.js?v=0.47-syscoi', text)
    text = re.sub(r'assets/reader-punctuation.js\?v=[^"\s]+', 'assets/reader-punctuation.js?v=0.47-titles', text)
    aggregate = data['relational_depth']['aggregate']
    measures = [(data['meta']['public_entry_count'], 'readable public entries'), (aggregate['reader_connected_entries'], 'with reader connections'),
                (aggregate['connection_bands'].get('rich', 0) + aggregate['connection_bands'].get('developing', 0), 'developing or rich'), (aggregate['reader_statements'], 'reader relationship statements')]
    pattern = r'<div class="metrics" id="homeMetrics"[^>]*>(?:\s*<div class="metric">.*?</div>){4}\s*</div>'
    assert re.search(pattern, text, re.S), 'Homepage metric contract changed'
    cells = ''.join('<div class="metric"><strong>' + str(n) + '</strong><span>' + label + '</span></div>' for n, label in measures)
    home.write_text(re.sub(pattern, '<div class="metrics" id="homeMetrics" aria-label="Atlas counts">' + cells + '</div>', text, count=1, flags=re.S), encoding='utf-8')
    changelog = ROOT / 'CHANGELOG.md'
    text = changelog.read_text(encoding='utf-8')
    if not re.search(r'^## 0\.47 [–—] ', text, re.M):
        text = text.replace('# Changelog\n', '# Changelog\n\n## 0.47 – 12 December 2026\n\n' + summary + '\n', 1)
    changelog.write_text(text, encoding='utf-8')
    citation = ROOT / 'CITATION.cff'
    text = re.sub(r'^version:.*$', "version: '0.47'", citation.read_text(encoding='utf-8'), flags=re.M)
    citation.write_text(re.sub(r'^date-released:.*$', "date-released: '2026-12-12'", text, flags=re.M), encoding='utf-8')
    sitemap = DOCS / 'sitemap.xml'
    text = sitemap.read_text(encoding='utf-8')
    for route in [packet['release_route']]:
        if 'https://transduction.systems' + route not in text:
            text = text.replace('</urlset>', '<url><loc>https://transduction.systems' + route + '</loc><lastmod>' + DATE + '</lastmod></url></urlset>')
    sitemap.write_text(text, encoding='utf-8')
    history(ROOT, RELEASE)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reverse', action='store_true')
    args = parser.parse_args()
    data = load(ROOT / 'data/public-data.json')
    if args.reverse:
        preserve_titles(reverse=True)
        if MARK in data:
            write(restore(data))

        for filename in ['docs/index.html', 'docs/updates/index.html']:
            replace_marked(ROOT / filename, marker=MARK)
        (DOCS / 'library/syscoi/audit.json').unlink(missing_ok=True)
        route = load(PACKET)['release_route']
        assert route == '/updates/2026-12-12-syscoi/'
        directory = DOCS / route.strip('/')
        (directory / 'index.html').unlink(missing_ok=True)
        if directory.exists() and not any(directory.iterdir()):
            directory.rmdir()
        sitemap = DOCS / 'sitemap.xml'
        if sitemap.exists():
            text = sitemap.read_text(encoding='utf-8')
            text = re.sub(r'<url>\s*<loc>' + re.escape('https://transduction.systems' + route) + r'</loc>.*?</url>', '', text, flags=re.S)
            sitemap.write_text(text, encoding='utf-8')
        return
    packet = load(PACKET)
    data = apply_packet(data, packet)
    write(data)
    subprocess.run([sys.executable, str(ROOT / 'scripts/reconcile_feedback_observations.py'), '--as-of', DATE], check=True)
    data = load(ROOT / 'data/public-data.json')
    quality = quality_result(data)
    quality.update(release=RELEASE, generated=DATE)
    for key in ['adversarial_review', 'doncaster_lineage_review']:
        quality[key] = data[key]
    for filename in ['data/relationship-quality.json', 'docs/assets/relationship-quality.json']:
        (ROOT / filename).write_text(json.dumps(quality, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    write_relational_document(data)
    readable()
    knowledge()
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_dependency_reader.py')], check=True)
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_adventure_42.py'), '--atlas-only'], check=True)
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_change_readings.py')], check=True)
    release_outputs(data, packet)
    print('0.47 SysCoI relationships applied:', json.dumps(data[MARK]['counts'], sort_keys=True))


if __name__ == '__main__':
    main()
