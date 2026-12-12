#!/usr/bin/env python3
"""Validate source scope, preserved identities, reversal, and reader contracts."""
import copy
import hashlib
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit

from apply_modelling_depth_46 import ROOT, DOCS, SOURCE, PACKET, MARK, ROWS, load, restore, apply_packet, fingerprint
from apply_iteration_17 import parse
from build_syscoi_intake import MANIFEST as SYSCOI_MANIFEST, OWNER as SYSCOI_OWNER
from reconcile_feedback_observations import graph_identity

PRIVATE = re.compile(r'(?i)(sharepoint|graph\.microsoft|mail\.google|sandbox:/|file://|localhost|127\.0\.0\.1|\b[a-z]:[\\/]|[?&](?:token|sig|access_token)=)')


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids, self.links, self.duplicates = set(), [], []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            if attrs['id'] in self.ids:
                self.duplicates.append(attrs['id'])
            self.ids.add(attrs['id'])
        if tag == 'a':
            assert attrs.get('href'), 'Navigation requires an href'
            self.links.append(attrs['href'])


def row_index(data, key, field):
    rows = {row[field]: row for row in data[key]}
    assert len(rows) == len(data[key]), 'Duplicate identity in ' + key
    return rows


def assert_links(path):
    parsed = Links()
    parsed.feed(path.read_text(encoding='utf-8'))
    assert not parsed.duplicates, (path, parsed.duplicates)
    for href in parsed.links:
        url = urlsplit(href)
        if url.scheme or url.netloc:
            assert url.scheme in ['http', 'https'], href
            continue
        if url.path.startswith('/'):
            target = DOCS / unquote(url.path).lstrip('/')
        else:
            target = path.parent / unquote(url.path) if url.path else path
        assert target.resolve().is_relative_to(DOCS.resolve()), href
        if target.is_dir():
            target /= 'index.html'
        assert target.is_file(), 'Missing internal destination: ' + href
        if url.fragment and not url.fragment.startswith('view='):
            other = Links()
            other.feed(target.read_text(encoding='utf-8'))
            assert url.fragment in other.ids, 'Missing fragment: ' + href
    return len(parsed.links)


def validate_graph(data, packet):
    assert data['meta']['release'] == '0.46'
    assert data['meta']['generated'] == '2026-12-02'
    assert not packet['human_editorial_acceptance_changed']
    assert not data[MARK]['human_editorial_acceptance_changed']
    assert not PRIVATE.search(json.dumps(packet, ensure_ascii=False)), 'Private provenance in public packet'
    baseline = restore(copy.deepcopy(data))
    assert fingerprint(baseline) == data[MARK]['baseline_sha256']
    expected = {'nodes': 0, 'profiles': 16, 'sources': 6, 'evidence': 29, 'edges': 16, 'journeys': 3}
    assert data[MARK]['counts'] == expected
    indexes = {key: row_index(data, key, field) for key, field in ROWS}
    old = {key: row_index(baseline, key, field) for key, field in ROWS}
    assert indexes['nodes'].keys() == old['nodes'].keys(), 'Canonical identities changed'
    for key in ['canonical_redirects', 'claims', 'corpus_registers', 'source_mining_register']:
        assert data.get(key) == baseline.get(key), 'Out-of-scope data changed: ' + key
    assert data['meta']['public_entry_count'] == 1290
    assert data['meta']['profile_count'] == len(data['profiles']) == 439
    # Edition 0.46 shipped with 1,069 other sources and 45 SysCoI intake rows.
    # Some posts reuse an existing source, so count their identities only once.
    release_sources = {sid for sid, row in indexes['sources'].items() if row.get('intake_owner') != SYSCOI_OWNER}
    intake_sources = {f"src_syscoi_post_{post['post_id']}" for post in load(SYSCOI_MANIFEST)['posts']}
    assert len(release_sources) == 1069, '0.46 source count changed outside the SysCoI register'
    assert indexes['sources'].keys() == release_sources | intake_sources, 'SysCoI source identities differ from the register'
    assert data['meta']['source_count'] == len(data['sources'])
    assert data['meta']['edge_count'] == len(data['edges']) == 3589
    assert data['meta']['evidence_count'] == len(data['evidence']) == 478
    assert data['meta']['journey_count'] == len(data['journeys']) == 33
    cohort = set(packet['cohort'])
    assert len(cohort) == 16 and not cohort & old['profiles'].keys()
    assert all(indexes['profiles'][ident] == profile for ident, profile in old['profiles'].items()), 'Prior exposition changed'
    for entry in packet['entries']:
        ident = entry['node_id']
        node, profile = indexes['nodes'][ident], indexes['profiles'][ident]
        assert node['label'] == old['nodes'][ident]['label']
        for key in ['canonical_id', 'aliases', 'review_status', 'reviewed_by', 'reviewed_at']:
            assert node.get(key) == old['nodes'][ident].get(key), (ident, 'Catalogue identity/review changed', key)
        assert node['publication_level'] == 'profile'
        assert profile['review_status'] == 'research_pass_needs_editor'
        assert not profile.get('reviewed_by') and not profile.get('reviewed_at')
        assert profile['assertion_scope']['source_exposition'] and profile['assertion_scope']['editorial_application']
        assert len(profile['summary'].split()) >= 130 and len(profile['canonical_definition'].split()) >= 12
        assert len(parse(profile['key_distinctions'])) >= 3 and len(parse(profile['practice_connections'])) >= 2
        assert parse(profile['open_checks']) and parse(profile['common_misreadings'])
        for sid in parse(profile['source_ids']):
            assert sid in indexes['sources'], (ident, sid)
        for eid in parse(profile['evidence_ids']):
            ev = indexes['evidence'][eid]
            assert ev['source_id'] in parse(profile['source_ids']), (ident, 'Evidence source not in profile')
            assert len(ev['locator']) >= 12 and ev['assertion_mode']
    source_updates = {s['id'] for s in packet['source_updates']}
    for ident, source in old['sources'].items():
        now = indexes['sources'][ident]
        if ident not in source_updates:
            assert now == source, 'Unrelated source metadata changed: ' + ident
        else:
            for key, value in source.items():
                assert now[key] == value, 'Prior source field replaced: ' + ident + ' / ' + key
    changed_edges = {edge['id'] for edge in packet['edges']}
    for ident, edge in old['edges'].items():
        if ident not in changed_edges:
            assert indexes['edges'][ident] == edge, 'Unrelated assertion changed: ' + ident
    kinds = {row['relation_type']: row for row in data['relation_types']}
    signatures = {}
    for proposed in packet['edges']:
        edge = indexes['edges'][proposed['id']]
        assert edge['source'] != edge['target'] and edge['source'] in indexes['nodes'] and edge['target'] in indexes['nodes']
        assert edge['claim_status'] == 'candidate' and not edge['reviewed_by'] and not edge['reviewed_at']
        assert edge['relation_type'] not in ['related_to', 'conceptually_related_to', 'legacy_association_unspecified']
        assert kinds[edge['relation_type']]['strict_dependency'] == 'no', 'No universal dependency is proposed by this packet'
        assert edge['source_locator'] and len(edge['scope_conditions'].split()) >= 15
        assert edge['assertion_mode'] in ['source_exposition', 'editorial_interpretation']
        assert parse(edge['evidence_ids']) and parse(edge['source_ids'])
        for eid in parse(proposed['evidence_ids']):
            assert indexes['evidence'][eid]['source_id'] in parse(edge['source_ids'])
        endpoints = (edge['source'], edge['target']) if edge['directed'] == 'true' else tuple(sorted([edge['source'], edge['target']]))
        signature = (endpoints, edge['relation_type'])
        assert signature not in signatures, 'Repeated packet assertion'
        signatures[signature] = edge['id']
        for existing in data['edges']:
            if existing['id'] == edge['id'] or existing['relation_type'] != edge['relation_type']:
                continue
            other = (existing['source'], existing['target']) if existing['directed'] == 'true' else tuple(sorted([existing['source'], existing['target']]))
            assert other != endpoints, 'Duplicate endpoint/type assertion: ' + edge['id']
    covered = set()
    for journey in packet['journeys']:
        assert len(journey['steps']) >= 6 and journey['review_status'] == 'research_pass_needs_editor'
        assert 'editorial' in journey['summary'].lower() or journey.get('connection_pass') == MARK
        for step in journey['steps']:
            assert step['node_id'] in indexes['profiles'] and len(step['narrative'].split()) >= 35
            covered.add(step['node_id'])
    assert cohort <= covered, 'The learning routes omit part of the finite cohort'
    assert len(packet['source_checks']) == len({s['source_id'] for s in packet['source_checks']}) == 11
    assert {s['source_id'] for s in packet['source_checks']} == {sid for e in packet['entries'] for sid in e['profile']['source_ids']}
    for check in packet['source_checks']:
        assert check['checked_date'] == '2026-12-02' and check['reading_scope'] and check['limits']
        for key in ['canonical_url', 'reading_url']:
            assert urlsplit(check[key]).scheme == 'https'
    fresh = apply_packet(copy.deepcopy(data), packet)
    assert graph_identity(fresh) == graph_identity(data), 'Repeat application changed graph or reversal record'
    assert fingerprint(restore(fresh)) == fingerprint(baseline), 'Repeat application cannot restore exact prior graph'
    protected = load(ROOT / 'sources/biographies-107-45/packet.json')['protected_file_sha256']
    for filename, digest in protected.items():
        assert hashlib.sha256((ROOT / filename).read_bytes()).hexdigest() == digest, 'Source-owner approved bytes changed: ' + filename
    for name in ['worlds.json', 'engine.js', 'app.js']:
        assert (ROOT / 'sources/adventure-42' / name).read_bytes() == (DOCS / '42' / name).read_bytes(), 'Adventure mechanic changed: ' + name
    return baseline


def main():
    packet, data = load(PACKET), load(ROOT / 'data/public-data.json')
    validate_graph(data, packet)
    home = (DOCS / 'index.html').read_text(encoding='utf-8')
    assert 'Latest update and remaining work' not in home
    assert 'href="/versions/">Version history</a>' in home
    assert 'href="/library/syscoi/">New reading from SysCoI</a>' in home
    reading_list = (DOCS / 'library/syscoi/index.html').read_text(encoding='utf-8')
    assert 'Reading list updated ' in reading_list and 'Graph research edition 0.41' not in reading_list
    for route in (packet['route'], packet['release_route'], '/updates/'):
        page_text = (DOCS / route.strip('/') / 'index.html').read_text(encoding='utf-8')
        assert '\u00c2\u00b7' not in page_text and '\u00e2\u20ac\u2122' not in page_text, route
    routes = [packet['route'], packet['release_route']]
    routes += ['/entries/' + ident + '/' for ident in packet['cohort']]
    routes += ['/journeys/' + j['id'] + '/' for j in packet['journeys']]
    checked = 0
    for route in routes:
        file = DOCS / route.strip('/') / 'index.html'
        text = file.read_text(encoding='utf-8')
        assert 'https://transduction.systems' + route in text
        assert 'aria-label="Open updates"' in text
        checked += assert_links(file)
        if route.startswith('/entries/'):
            record = load(file.parent / 'record.json')
            assert record['release'] == '0.46' and record['profile']['review_status'] == 'research_pass_needs_editor'
            assert record['evidence_locators'] and all('excerpt_or_summary' not in e for e in record['evidence_locators'])
    reader = (DOCS / packet['route'].strip('/') / 'index.html').read_text(encoding='utf-8')
    assert 'Fictional teaching case.' in reader and 'editorial' in reader.lower()
    assert reader.count('class="source-detail"') == 11
    for name in ['loop-model.js', 'loop-reader.js', 'reader.css']:
        assert (SOURCE / name).read_bytes() == (DOCS / packet['route'].strip('/') / name).read_bytes()
    for source, generated in [('packet.json', 'research-packet.json'), ('source-checks.json', 'source-checks.json')]:
        assert (SOURCE / source).read_bytes() == (DOCS / packet['route'].strip('/') / generated).read_bytes()
    manifest = load(DOCS / 'library/art-of-change-making/manifest.json')
    assert manifest['guide_edition'] == '1.0' and manifest['developed_readings'] == 6 and manifest['inventory_records'] == 73
    assert manifest['graph_release'] == '0.46' and manifest['graph_changes'] == 0
    inventory = load(ROOT / 'sources/change-readings/article-inventory.json')
    assert len(inventory['items']) == 73 and manifest['full_primary_readings'] == 2 and manifest['partial_primary_readings'] == 4
    edition = load(DOCS / 'reader-edition.json')
    assert edition['reader_release'] == edition['graph_release'] == '0.46'
    assert load(DOCS / '42/manifest.json')['graph_release'] == '0.46'
    assert load(DOCS / 'entries/manifest.json')['entry_count'] == 439
    assert load(DOCS / 'entries/manifest.json')['journey_count'] == 33
    generated = [ROOT / 'data/public-data.json', DOCS / 'index.html', DOCS / 'reader-edition.json',
                 DOCS / 'entries/manifest.json', DOCS / '42/manifest.json', DOCS / 'versions/index.html',
                 DOCS / 'sitemap.xml', ROOT / 'documentation/NEXT_WORK.md', ROOT / 'documentation/TANGLE_STATE.md']
    generated += [DOCS / route.strip('/') / 'index.html' for route in routes]
    before = {str(file): hashlib.sha256(file.read_bytes()).hexdigest() for file in generated}
    subprocess.run([sys.executable, str(ROOT / 'scripts/apply_modelling_depth_46.py')], check=True)
    after = {str(file): hashlib.sha256(file.read_bytes()).hexdigest() for file in generated}
    assert before == after, 'Repeat generation drift: ' + repr([f for f in before if before[f] != after[f]])
    report = dict(status='passed', profiles=16, source_works_used=11, source_rows_added=6,
                  evidence_or_derivation_records=29, added_connections=16, revised_provisional_connections=11,
                  journeys=3, canonical_ids_preserved=1290, exact_graph_reversal=True,
                  protected_hashes=len(load(ROOT / 'sources/biographies-107-45/packet.json')['protected_file_sha256']),
                  internal_links_checked=checked, repeat_generation='unchanged',
                  human_editorial_acceptance_changed=False,
                  source_packet_sha256=hashlib.sha256(PACKET.read_bytes()).hexdigest())
    out = ROOT / 'validation/modelling-depth-46'
    out.mkdir(parents=True, exist_ok=True)
    (out / 'structure.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report))


if __name__ == '__main__':
    main()
