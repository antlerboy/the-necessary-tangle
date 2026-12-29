#!/usr/bin/env python3
"""Project the public reading packet and the unchanged observations onto release 0.57."""
import argparse
import copy
import hashlib
import json
import re
import subprocess
import sys
from html import escape

from apply_iteration_17 import enc, parse, edge_record, node_record, profile_record, source_record
from apply_modelling_depth_46 import (
    ROOT, DOCS, ROWS, VALUES as BASE_VALUES, load, link, fingerprint,
    calculate_relational_depth, write_relational_document, graph_metrics, calculate, write,
    quality_result, readable, knowledge, page, replace_marked, history)
from apply_syscoi_relationships import render_connections, substantive, post_sid
from build_syscoi_intake import write_json, validate_manifest, encoded

MARK = 'neighbourhoods_58'
RELEASE = '0.58'
DATE = '2026-12-29'
RESEARCH = ROOT / 'sources/neighbourhoods/research-58.json'
MANIFEST = ROOT / 'sources/syscoi/intake.json'
PACKET = ROOT / 'sources/syscoi/relationships.json'
PREVIOUS = ROOT / 'sources/syscoi/releases/0.57'
VALUES = BASE_VALUES + ['syscoi_intake']
REVIEW = 'research_pass_needs_editor'
SUMMARY = ('Follow an argument from one entry to the next, compare two neighbourhoods, and check each step against its sources. '
           'The new readings include the Cybernetics Society, SCiO’s SysBoK, rival uses of autopoiesis, two tests for emergence, and a dispute about what Soft Systems Methodology can change.')


def restore(data):
    record = data.pop(MARK, None)
    if not record:
        return data
    for key, field in ROWS:
        originals = {r[field]: r for r in record['originals'][key]}
        added = set(record['added_ids'][key])
        data[key] = [copy.deepcopy(originals.get(r[field], r)) for r in data[key] if r[field] not in added]
    for key in VALUES:
        if key in record['original_values']:
            data[key] = copy.deepcopy(record['original_values'][key])
        else:
            data.pop(key, None)
    assert fingerprint(data) == record['baseline_sha256'], '0.58 reversal drift'
    return data


def apply_packet(graph, research, packet, manifest):
    data = restore(copy.deepcopy(graph))
    baseline = copy.deepcopy(data)
    assert data['meta']['release'] == '0.57'
    assert packet['release'] == research['release'] == RELEASE
    historical = load(PREVIOUS / 'relationships.json')
    validate_manifest(manifest)
    assert manifest == load(PREVIOUS / 'intake.json')
    assert all(packet[k] == historical[k] for k in ['cohort', 'posts', 'legacy_review', 'nodes'])
    assert not packet['delta_posts']
    assert packet['edges'][:len(historical['edges'])] == historical['edges']
    observations = {p['post_id']: p for p in manifest['posts']}
    intake = data['syscoi_intake']
    assert intake['manifest_sha256'] == hashlib.sha256(encoded(manifest).encode()).hexdigest()
    assert intake['relationship_packet_sha256'] == fingerprint(historical)
    posts = {p['post_id']: p for p in intake['posts']}
    assert set(posts) == set(observations)
    index = {key: {r[field]: r for r in data[key]} for key, field in ROWS}
    types = {row['relation_type']: row for row in data['relation_types']}

    def add(key, row, field='id'):
        assert row[field] not in index[key], row[field]
        data[key].append(row)
        index[key][row[field]] = row

    for s in research['sources']:
        assert s['url'].startswith('https://')
        assert all(row.get('url') != s['url'] for row in data['sources'])
        row = source_record(s['id'], s['title'], s['source_type'], s['url'], s['notes'],
                            s['creators'], s['publisher'], s['date'], doi=s.get('doi', ''),
                            quality='B' if s['source_type'] in ['publisher_record', 'journal_abstract', 'reference_work'] else 'A')
        row.update(last_checked=DATE, review_status=REVIEW, connection_pass=MARK)
        add('sources', row)

    for r in research['entries']:
        key = r['id']
        assert key not in data['canonical_redirects']
        assert set(r['source_ids']) <= index['sources'].keys()
        if key in index['nodes']:
            node = index['nodes'][key]
            assert key not in index['profiles'] and node['publication_level'] in ('research_stub', 'described')
            assert node['public_visibility'] == 'public' or key in {
                'comparator_corpus_scio_sysbok', 'comparator_corpus_cybernetics_society_education_package'}
            assert (node['label'], node['entity_type']) == (r['label'], r['entity_type'])
            # Keep identity and the original catalogue decision, separately from the new profile.
            node.update(description=r['definition'], canonical_definition=r['definition'], public_stub_text='',
                        aliases=enc(list(dict.fromkeys(parse(node['aliases']) + r['aliases']))),
                        public_visibility='public', publication_level='profile')
        else:
            seed = hashlib.sha256(key.encode()).digest()
            x, y = [round(.14 + .72 * int.from_bytes(seed[i:i+3], 'big') / 16777216, 6) for i in (0, 3)]
            node = node_record(key, r['label'], r['entity_type'], r['definition'], r['source_ids'], x, y, [],
                               aliases=r['aliases'])
            node.update(status='candidate', review_status=REVIEW, reviewed_by='', reviewed_at='',
                        set_tags=enc([]), inclusion_reason=MARK, connection_pass=MARK)
            add('nodes', node)
        node['source_ids'] = enc(list(dict.fromkeys(parse(node['source_ids']) + r['source_ids'])))
        node['public_source_count'] = sum(index['sources'][sid].get('public_link_status') == 'public_link'
                                          for sid in parse(node['source_ids']))
        node['no_public_link_count'] = len(parse(node['source_ids'])) - node['public_source_count']
        profile = profile_record(key, r['summary'], r['why'], [r['distinction']], [], [], [],
                                 [r['practice']], [], [r['check']], r['source_ids'])
        profile.update(title=r['label'], canonical_definition=r['definition'], last_researched=DATE,
                       review_status=REVIEW, reviewed_by='', reviewed_at='', connection_pass=MARK,
                       editorial_note='This reading awaits editorial review.')
        add('profiles', profile, 'node_id')

    triples = {(r['source'], r['relation_type'], r['target']) for r in data['edges']}
    modes = {'asserted': 'Source attribution', 'interpreted': 'Editorial interpretation',
             'reported': 'Position reported by another author'}

    def statement(e, from_post=False):
        a, b, t = e['source'], e['target'], e['relation_type']
        for key in [a, b]:
            assert index['nodes'][key]['public_visibility'] == 'public' and key not in data['canonical_redirects']
        assert a != b and (a, t, b) not in triples, e['id']
        assert t not in {'related_to', 'associated_with', 'conceptually_related_to', 'legacy_association_unspecified'}
        rule = types[t]
        if rule['directed'] == 'false':
            assert (b, t, a) not in triples
        triples.add((a, t, b))
        mode, scope = e['assertion_mode'], e['scope_conditions']
        assert len(scope.split()) >= 10 and e['plain_phrase'].strip() and e['passages'], e['id']
        sources, proofs, locators = [], [], []
        for i, p in enumerate(e['passages'], 1):
            post = p.get('post_id')
            sid = post_sid(post) if from_post else p['source_id']
            eid = 'ev_' + e['id'] + '_' + str(post if from_post else i)
            assert sid in index['sources'] and p['locator'].strip() and p['url'].startswith('https://')
            proof = dict(id=eid, source_id=sid, locator=p['locator'], url=p['url'], excerpt_or_summary=scope,
                         evidence_type='located_public_reading', assertion_mode=mode, quality_tier='C',
                         public_evidence_status='public', review_status=REVIEW, connection_pass=MARK,
                         licence='Original paraphrase. Source terms apply.')
            if from_post:
                assert post == 29902 and posts[post]['atlas_id'] in (a, b)
                assert observations[post]['content_sha256'] == posts[post]['content_sha256']
                assert p['url'] == observations[post]['primary_url']
                proof['content_hash'] = observations[post]['content_sha256']
                posts[post]['edge_ids'].append(e['id'])
                posts[post]['evidence_ids'].append(eid)
            add('evidence', proof)
            proofs.append(eid)
            locators.append(p['locator'])
            if sid not in sources:
                sources.append(sid)
        row = edge_record(e['id'], a, b, t, rule['relation_family'], e['plain_phrase'], sources,
                          ' · '.join(locators), scope, status='candidate', mode=mode, confidence='not quantified',
                          review_label=modes[mode] + ', awaiting review')
        row.update(directed=rule['directed'], evidence_ids=enc(proofs), connection_pass=MARK)
        if mode == 'reported':
            row['inference_method'] = 'Attribution in the named secondary account'
        if rule.get('strict_dependency') == 'yes':
            assert mode == 'interpreted' and rule['directed'] == 'true'
            row['dependency_kind'] = t.removesuffix('_prerequisite')
        if from_post:
            assert substantive(row)
        add('edges', row)

    for edge in research['statements']:
        statement(edge)
    for edge in packet['edges'][len(historical['edges']):]:
        statement(edge, True)
    for resource in intake['resources']:
        resource['edge_ids'] = sorted({e for k in resource['post_ids'] for e in posts[k]['edge_ids']})
    intake.update(graph_release=RELEASE, graph_edges_added=len(packet['edges']),
                  relationship_packet_sha256=fingerprint(packet))
    intake['audit'].update(release=RELEASE, revised_or_new=[], further_connections=[29902],
                           continuous_edge_count=len({e for p in posts.values() for e in p['edge_ids']}))
    for row in intake['audit']['earlier']:
        if row.get('atlas_id'):
            row['after'] = [e['id'] for e in data['edges']
                            if row['atlas_id'] in (e['source'], e['target']) and substantive(e)]
    data['relational_depth'] = calculate_relational_depth(data)
    data['relational_depth'].update(release=RELEASE, generated=DATE)
    data['graph_snapshot'] = calculate(data)
    metrics = graph_metrics(data)
    aggregate = data['relational_depth']['aggregate']
    public_ids = {n['id'] for n in data['nodes'] if n.get('public_visibility') == 'public'
                  and data.get('canonical_redirects', {}).get(n['id'], n['id']) == n['id']}
    data['meta'].update(
        release=RELEASE, generated=DATE, iteration_focus=research['title'],
        release_digest_url='https://transduction.systems' + research['release_route'], release_note=SUMMARY,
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
    originals, added = {}, {}
    for key, field in ROWS:
        before = {r[field]: r for r in baseline[key]}
        originals[key] = [r for r in baseline[key] if r != index[key][r[field]]]
        added[key] = [r[field] for r in data[key] if r[field] not in before]
        assert key == 'nodes' or not originals[key]
    data[MARK] = dict(originals=originals, added_ids=added, original_values={k: baseline[k] for k in VALUES if k in baseline},
                      baseline_sha256=fingerprint(baseline), research_sha256=fingerprint(research),
                      source_packet='sources/neighbourhoods/research-58.json', human_editorial_acceptance_changed=False)
    return data

def release_outputs(data, research, manifest):
    register = DOCS / 'library/syscoi'
    intake = data['syscoi_intake']
    write_json(register / 'intake.json', dict(intake, observed_posts=manifest['posts']))
    write_json(register / 'audit.json', intake['audit'])
    (register / 'index.html').write_text(render_connections(data, intake, manifest=manifest), encoding='utf-8')
    catalogue = DOCS / 'library/catalogue.json'
    book = load(catalogue)
    posts = {r['post_id']: r for r in intake['posts']}
    for r in book['records']:
        ids = [k for k in r.get('syscoi_post_ids', []) if k in posts]
        if ids:
            r['syscoi_edge_ids'] = sorted({e for k in ids for e in posts[k]['edge_ids']})
    catalogue.write_text(json.dumps(book, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    route, title = research['release_route'], research['title']
    write_json(DOCS / 'reader-edition.json', dict(reader_release=RELEASE, graph_release=RELEASE,
               date=DATE, title=title, reading_url=research['route'], release_url=route, summary=SUMMARY))
    folder = DOCS / route.strip('/')
    folder.mkdir(parents=True, exist_ok=True)
    body = '<p>Release 0.58 · 29 December 2026</p><p>' + escape(SUMMARY) + '</p>'
    body += (ROOT / 'sources/neighbourhoods/reading.html').read_text(encoding='utf-8')
    previous = data[MARK]['original_values']['relational_depth']['by_node']
    depth = data['relational_depth']['by_node']
    newly_linked = sum(not old['visible_connections'] and depth[k]['visible_connections'] > 0
                       for k, old in previous.items())
    added = data[MARK]['added_ids']
    body += ('<h2>What changed in the atlas?</h2>'
             f'<p>This edition adds {len(added["edges"])} candidate statements and {len(added["profiles"])} developed accounts. '
             f'All {newly_linked} entries that lacked a public neighbour now have a sourced connection. The entry for System also gains its first links beyond a catalogue listing. Two earlier catalogue records now open as entries, and the earlier reading on Gaia keeps its original identity. '
             'Six of the statements develop the existing Colorado River reading. The observation, author credit, and original link are unchanged. These readings await editorial review.</p>'
             '<p>' + link('/library/syscoi/#post-29902', 'Colorado River reading') + ' · ' +
             link('/updates/2026-12-29-syscoi-colorado-river/', 'Previous edition 0.57') + '</p>')
    (folder / 'index.html').write_text(page(title, SUMMARY, route, body, RELEASE), encoding='utf-8')
    replace_marked(DOCS / 'updates/index.html',
                   '<section><h2>' + link(route, 'Release 0.58 · ' + title) + '</h2><p>' +
                   escape(SUMMARY) + '</p></section>', '<main>\n', marker=MARK)
    home = DOCS / 'index.html'
    text = home.read_text(encoding='utf-8')
    text = re.sub(r'<a id="releaseBadge"[^>]*>Release [^<]+</a>',
                  '<a id="releaseBadge" data-reader-release="0.58" href="/versions/" aria-label="Version history, current release 0.58">Release 0.58</a>', text, count=1)
    text = re.sub(r'assets/public-data.js\?v=[^"\s]+', 'assets/public-data.js?v=0.58-neighbourhoods', text)
    aggregate = data['relational_depth']['aggregate']
    measures = [(data['meta']['public_entry_count'], 'readable public entries'),
                (aggregate['reader_connected_entries'], 'with reader connections'),
                (sum(aggregate['connection_bands'].get(k, 0) for k in ('rich', 'developing')), 'developing or rich'),
                (aggregate['reader_statements'], 'reader relationship statements')]
    cells = ''.join(f'<div class="metric"><strong>{n}</strong><span>{label}</span></div>' for n, label in measures)
    text, count = re.subn(r'<div class="metrics" id="homeMetrics"[^>]*>(?:\s*<div class="metric">.*?</div>){4}\s*</div>',
                          '<div class="metrics" id="homeMetrics" aria-label="Atlas counts">' + cells + '</div>',
                          text, count=1, flags=re.S)
    assert count == 1
    home.write_text(text, encoding='utf-8')
    changelog = ROOT / 'CHANGELOG.md'
    text = changelog.read_text(encoding='utf-8')
    if not re.search(r'^## 0\.58 [–—] ', text, re.M):
        changelog.write_text(text.replace('# Changelog\n', '# Changelog\n\n## 0.58 – 29 December 2026\n\n' +
                                          SUMMARY + '\n', 1), encoding='utf-8')
    citation = ROOT / 'CITATION.cff'
    text = re.sub(r'^version:.*$', "version: '0.58'", citation.read_text(encoding='utf-8'), flags=re.M)
    citation.write_text(re.sub(r'^date-released:.*$', "date-released: '2026-12-29'", text, flags=re.M), encoding='utf-8')
    sitemap = DOCS / 'sitemap.xml'
    text = sitemap.read_text(encoding='utf-8')
    for url in [route, research['route']]:
        if 'https://transduction.systems' + url not in text:
            text = text.replace('</urlset>', '<url><loc>https://transduction.systems' + url +
                                '</loc><lastmod>' + DATE + '</lastmod></url></urlset>')
    sitemap.write_text(text, encoding='utf-8')
    history(ROOT, RELEASE)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reverse', action='store_true')
    args = parser.parse_args()
    data = load(ROOT / 'data/public-data.json')
    research = load(RESEARCH)
    if args.reverse:
        if MARK in data:
            write(restore(data))
        replace_marked(DOCS / 'updates/index.html', marker=MARK)
        sitemap = DOCS / 'sitemap.xml'
        for route in [research['release_route'], research['route']]:
            (DOCS / route.strip('/') / 'index.html').unlink(missing_ok=True)
            if sitemap.exists():
                text = sitemap.read_text(encoding='utf-8')
                text = re.sub(r'<url>\s*<loc>' + re.escape('https://transduction.systems' + route) +
                              r'</loc>.*?</url>', '', text, flags=re.S)
                sitemap.write_text(text, encoding='utf-8')
        return
    manifest = load(MANIFEST)
    data = apply_packet(data, research, load(PACKET), manifest)
    write(data)
    def build(script, *args):
        subprocess.run([sys.executable, str(ROOT / 'scripts' / script), *args], check=True)
    build('reconcile_feedback_observations.py', '--as-of', DATE)
    data = load(ROOT / 'data/public-data.json')
    quality = quality_result(data)
    quality.update(release=RELEASE, generated=DATE)
    for key in ['adversarial_review', 'doncaster_lineage_review']:
        quality[key] = data[key]
    for filename in ['data/relationship-quality.json', 'docs/assets/relationship-quality.json']:
        (ROOT / filename).write_text(json.dumps(quality, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    write_relational_document(data)
    (DOCS / 'neighbourhoods').mkdir(exist_ok=True)
    readable()
    knowledge()
    build('build_dependency_reader.py')
    build('build_adventure_42.py', '--atlas-only')
    build('build_change_readings.py')
    release_outputs(data, research, manifest)
    print('0.58: checked additions and derived reader counts applied')


if __name__ == '__main__':
    main()
