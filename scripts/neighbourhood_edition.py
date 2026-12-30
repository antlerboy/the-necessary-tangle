#!/usr/bin/env python3
"""Reversible reading editions. The release files supply the frozen inputs, history checks, and digest."""
import argparse
import copy
import hashlib
import json
import re
import subprocess
import sys
from collections import Counter
from dataclasses import dataclass
from datetime import date
from html import escape
from pathlib import Path
from typing import Callable

from apply_iteration_17 import enc, parse, edge_record, node_record, profile_record, source_record
from apply_modelling_depth_46 import (
    ROOT, DOCS, ROWS, VALUES as BASE_VALUES, load, link, fingerprint,
    calculate_relational_depth, write_relational_document, graph_metrics, calculate, write,
    quality_result, readable, knowledge, page, replace_marked, history)
from apply_syscoi_relationships import render_connections, substantive, post_sid
from build_syscoi_intake import write_json, validate_manifest, encoded

VALUES = BASE_VALUES + ['syscoi_intake']
REVIEW = 'research_pass_needs_editor'


@dataclass(frozen=True)
class Edition:
    mark: str
    release: str
    day: str
    research: Path
    manifest: Path
    packet: Path
    previous: Path
    summary: str
    digest: Callable
    check_history: Callable
    new_routes: tuple
    open_records: tuple = ()
    preserve_catalogue: bool = False

    @property
    def date_label(self):
        day = date.fromisoformat(self.day)
        return f'{day.day} {day:%B %Y}'


def undo(data, edition):
    record = data.pop(edition.mark, None)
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
    assert fingerprint(data) == record['baseline_sha256'], edition.release + ' reversal drift'
    return data


def apply_edition(graph, research, packet, manifest, edition):
    data = undo(copy.deepcopy(graph), edition)
    baseline = copy.deepcopy(data)
    assert data['meta']['release'] == edition.previous.name
    assert packet['release'] == research['release'] == edition.release
    historical = load(edition.previous / 'relationships.json')
    assert historical['release'] == edition.previous.name
    validate_manifest(manifest)
    assert manifest == load(edition.previous / 'intake.json')
    assert all(packet[k] == historical[k] for k in ['cohort', 'posts', 'nodes'])
    edition.check_history(packet, historical)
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
        row.update(last_checked=edition.day, review_status=REVIEW, connection_pass=edition.mark)
        add('sources', row)

    for r in research['entries']:
        key = r['id']
        assert key not in data['canonical_redirects']
        assert set(r['source_ids']) <= index['sources'].keys()
        keep_record = False
        if key in index['nodes']:
            node = index['nodes'][key]
            assert key not in index['profiles']
            assert node['public_visibility'] == 'public' or key in edition.open_records
            assert (node['label'], node['entity_type']) == (r['label'], r['entity_type'])
            # An established description and a new, unreviewed profile can coexist.
            if edition.preserve_catalogue and node['publication_level'] == 'profile':
                keep_record = True
            else:
                assert node['publication_level'] in ('research_stub', 'described')
                if not edition.preserve_catalogue or (node['status'] != 'accepted' and not node.get('reviewed_by')):
                    node.update(description=r['definition'], canonical_definition=r['definition'], public_stub_text='')
                node.update(aliases=enc(list(dict.fromkeys(parse(node['aliases']) + r['aliases']))),
                            public_visibility='public', publication_level='profile')
        else:
            seed = hashlib.sha256(key.encode()).digest()
            x, y = [round(.14 + .72 * int.from_bytes(seed[i:i+3], 'big') / 16777216, 6) for i in (0, 3)]
            node = node_record(key, r['label'], r['entity_type'], r['definition'], r['source_ids'], x, y, [],
                               aliases=r['aliases'])
            node.update(status='candidate', review_status=REVIEW, reviewed_by='', reviewed_at='',
                        set_tags=enc([]), inclusion_reason=edition.mark, connection_pass=edition.mark)
            add('nodes', node)
        if not keep_record:
            node['source_ids'] = enc(list(dict.fromkeys(parse(node['source_ids']) + r['source_ids'])))
            node['public_source_count'] = sum(index['sources'][sid].get('public_link_status') == 'public_link'
                                              for sid in parse(node['source_ids']))
            node['no_public_link_count'] = len(parse(node['source_ids'])) - node['public_source_count']
        profile = profile_record(key, r['summary'], r['why'], [r['distinction']], [], [], [],
                                 [r['practice']], [], [r['check']], r['source_ids'])
        profile.update(title=r['label'], canonical_definition=r['definition'], last_researched=edition.day,
                       review_status=REVIEW, reviewed_by='', reviewed_at='', connection_pass=edition.mark,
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
            assert ('post_id' in p) != ('source_id' in p)
            sid = post_sid(post) if post is not None else p['source_id']
            eid = 'ev_' + e['id'] + '_' + str(post if post is not None else i)
            assert sid in index['sources'] and p['locator'].strip() and p['url'].startswith('https://')
            proof = dict(id=eid, source_id=sid, locator=p['locator'], url=p['url'], excerpt_or_summary=scope,
                         evidence_type='located_public_reading', assertion_mode=mode, quality_tier='C',
                         public_evidence_status='public', review_status=REVIEW, connection_pass=edition.mark,
                         licence='Original paraphrase. Source terms apply.')
            if post is not None:
                assert from_post and post in posts and posts[post]['atlas_id'] in (a, b)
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
        row.update(directed=rule['directed'], evidence_ids=enc(proofs), connection_pass=edition.mark)
        if mode == 'reported':
            row['inference_method'] = 'Attribution in the named secondary account'
        if rule.get('strict_dependency') == 'yes':
            assert mode == 'interpreted' and rule['directed'] == 'true'
            row['dependency_kind'] = t.removesuffix('_prerequisite')
        if from_post:
            assert substantive(row) and any('post_id' in p for p in e['passages'])
        add('edges', row)

    for edge in research['statements']:
        statement(edge)
    further = packet['edges'][len(historical['edges']):]
    for edge in further:
        statement(edge, True)
    for resource in intake['resources']:
        resource['edge_ids'] = sorted({e for k in resource['post_ids'] for e in posts[k]['edge_ids']})
    intake.update(graph_release=edition.release, graph_edges_added=len(packet['edges']),
                  relationship_packet_sha256=fingerprint(packet))
    intake['audit'].update(release=edition.release, revised_or_new=[], further_connections=sorted(
        {p['post_id'] for e in further for p in e['passages'] if 'post_id' in p}),
                           continuous_edge_count=len({e for p in posts.values() for e in p['edge_ids']}))
    routes = {r['post_id']: r for r in packet['legacy_review'] if r.get('reading_route')}
    for row in intake['audit']['earlier']:
        if row.get('atlas_id'):
            row['after'] = [e['id'] for e in data['edges']
                            if row['atlas_id'] in (e['source'], e['target']) and substantive(e)]
        if row['post_id'] in routes:
            route = routes[row['post_id']]
            edge = index['edges'][route['reading_route']]
            assert row['atlas_id'] == route['atlas_id'] == edge['source'] and not row['after']
            assert edge['relation_type'] == 'offers_reading_route_to' and not substantive(edge)
            row.update(status='existing route', note=route['note'], reading_route=edge['id'])
    if routes:
        intake['audit']['provisional_sessions'] = sorted(routes)
    intake['audit']['counts'] = dict(Counter(r['status'] for r in intake['audit']['earlier']))
    data['relational_depth'] = calculate_relational_depth(data)
    data['relational_depth'].update(release=edition.release, generated=edition.day)
    data['graph_snapshot'] = calculate(data)
    metrics = graph_metrics(data)
    aggregate = data['relational_depth']['aggregate']
    public_ids = {n['id'] for n in data['nodes'] if n.get('public_visibility') == 'public'
                  and data.get('canonical_redirects', {}).get(n['id'], n['id']) == n['id']}
    data['meta'].update(
        release=edition.release, generated=edition.day, iteration_focus=research['title'],
        release_digest_url='https://transduction.systems' + research['release_route'], release_note=edition.summary,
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
    data[edition.mark] = dict(originals=originals, added_ids=added, original_values={k: baseline[k] for k in VALUES if k in baseline},
                      baseline_sha256=fingerprint(baseline), research_sha256=fingerprint(research),
                      source_packet=edition.research.relative_to(ROOT).as_posix(), human_editorial_acceptance_changed=False)
    if research.get('members'):
        data[edition.mark]['member_ids'] = [m['node_id'] for m in research['members']]
    return data


def release_outputs(data, research, manifest, edition):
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
    write_json(DOCS / 'reader-edition.json', dict(reader_release=edition.release, graph_release=edition.release,
               date=edition.day, title=title, reading_url=research['route'], release_url=route, summary=edition.summary))
    folder = DOCS / route.strip('/')
    folder.mkdir(parents=True, exist_ok=True)
    body = f'<p>Release {edition.release} · {edition.date_label}</p><p>' + escape(edition.summary) + '</p>'
    body += edition.digest(data)
    (folder / 'index.html').write_text(page(title, edition.summary, route, body, edition.release), encoding='utf-8')
    replace_marked(DOCS / 'updates/index.html',
                   '<section><h2>' + link(route, 'Release ' + edition.release + ' · ' + title) + '</h2><p>' +
                   escape(edition.summary) + '</p></section>', '<main>\n', marker=edition.mark)
    home = DOCS / 'index.html'
    text = home.read_text(encoding='utf-8')
    text = re.sub(r'<a id="releaseBadge"[^>]*>Release [^<]+</a>',
                  f'<a id="releaseBadge" data-reader-release="{edition.release}" href="/versions/" '
                  f'aria-label="Version history, current release {edition.release}">Release {edition.release}</a>', text, count=1)
    text = re.sub(r'assets/public-data.js\?v=[^"\s]+', f'assets/public-data.js?v={edition.release}-neighbourhoods', text)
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
    if not re.search(r'^## ' + re.escape(edition.release) + ' [–—] ', text, re.M):
        entry = f'\n## {edition.release} – {edition.date_label}\n\n{edition.summary}\n'
        changelog.write_text(text.replace('# Changelog\n', '# Changelog\n' + entry, 1), encoding='utf-8')
    citation = ROOT / 'CITATION.cff'
    text = re.sub(r'^version:.*$', f"version: '{edition.release}'", citation.read_text(encoding='utf-8'), flags=re.M)
    citation.write_text(re.sub(r'^date-released:.*$', f"date-released: '{edition.day}'", text, flags=re.M), encoding='utf-8')
    sitemap = DOCS / 'sitemap.xml'
    text = sitemap.read_text(encoding='utf-8')
    for url in (route, *edition.new_routes):
        if '<loc>https://transduction.systems' + url + '</loc>' not in text:
            text = text.replace('</urlset>', '<url><loc>https://transduction.systems' + url +
                                '</loc><lastmod>' + edition.day + '</lastmod></url></urlset>')
    sitemap.write_text(text, encoding='utf-8')
    history(ROOT, edition.release)


def run(edition):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reverse', action='store_true')
    args = parser.parse_args()
    data = load(ROOT / 'data/public-data.json')
    research = load(edition.research)
    if args.reverse:
        if edition.mark in data:
            write(undo(data, edition))
        replace_marked(DOCS / 'updates/index.html', marker=edition.mark)
        sitemap = DOCS / 'sitemap.xml'
        for route in (research['release_route'], *edition.new_routes):
            (DOCS / route.strip('/') / 'index.html').unlink(missing_ok=True)
            if sitemap.exists():
                text = sitemap.read_text(encoding='utf-8')
                text = re.sub(r'<url>\s*<loc>' + re.escape('https://transduction.systems' + route) +
                              r'</loc>.*?</url>', '', text, flags=re.S)
                sitemap.write_text(text, encoding='utf-8')
        return
    manifest = load(edition.manifest)
    data = apply_edition(data, research, load(edition.packet), manifest, edition)
    write(data)
    def build(script, *args):
        subprocess.run([sys.executable, str(ROOT / 'scripts' / script), *args], check=True)
    build('reconcile_feedback_observations.py', '--as-of', edition.day)
    data = load(ROOT / 'data/public-data.json')
    quality = quality_result(data)
    quality.update(release=edition.release, generated=edition.day)
    for key in ['adversarial_review', 'doncaster_lineage_review']:
        quality[key] = data[key]
    for filename in ['data/relationship-quality.json', 'docs/assets/relationship-quality.json']:
        (ROOT / filename).write_text(json.dumps(quality, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    write_relational_document(data)
    for route in ('/neighbourhoods/', *edition.new_routes):
        (DOCS / route.strip('/')).mkdir(parents=True, exist_ok=True)
    readable()
    knowledge()
    build('build_dependency_reader.py')
    build('build_adventure_42.py', '--atlas-only')
    build('build_change_readings.py')
    release_outputs(data, research, manifest, edition)
    print(edition.release, 'checked additions and derived reader counts applied')
