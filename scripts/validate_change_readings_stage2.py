#!/usr/bin/env python3
"""Check evidence scope, current queue, composable generation, links, and offline boundary."""
import hashlib
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
SOURCE = ROOT / 'sources/change-readings-stage2'
OUT = ROOT / 'validation/change-readings-stage2'
ROUTE = '/reading/who-can-change-what/'
BEACON = '<script defer src="https://transduction.systems/events/analytics.js"></script>'


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.ids, self.resources = [], set(), []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            assert attrs['id'] not in self.ids, 'Duplicate HTML identity: ' + attrs['id']
            self.ids.add(attrs['id'])
        if tag == 'a':
            assert attrs.get('href'), 'Navigation must have href'
            self.links.append(attrs['href'])
        if tag in ['script', 'img', 'iframe', 'video', 'audio', 'source', 'object'] and any(key in attrs for key in ['src', 'srcset', 'data', 'poster']):
            self.resources.append((tag, attrs))
        if tag == 'link' and attrs.get('rel') in ['stylesheet', 'icon', 'preload']:
            self.resources.append((tag, attrs))


def digest(paths):
    return {str(path.relative_to(ROOT)): hashlib.sha256(path.read_bytes()).hexdigest() for path in paths}


def main():
    packet = json.loads((SOURCE / 'evidence-packet.json').read_text(encoding='utf-8'))
    journeys = json.loads((SOURCE / 'journeys.json').read_text(encoding='utf-8'))['journeys']
    inventory = json.loads((ROOT / 'sources/change-readings/article-inventory.json').read_text(encoding='utf-8'))['items']
    rows = packet['records']
    primary = [source for row in rows for source in row['primary_sources']]
    assert len(primary) == 17
    assert sum(source['inspection_level'] == 'partial' for source in primary) == packet['reading_counts']['primary_partial_inspections'] == 9
    assert sum(source['inspection_level'] == 'visible main text' for source in primary) == packet['reading_counts']['primary_visible_main_texts'] == 8
    ids = {row['id'] for row in rows}
    assert len(rows) == len(ids) == 12 and len(journeys) == 3
    assert {step['reading'] for journey in journeys for step in journey['steps']} == ids
    assert all(len(journey['steps']) == 4 for journey in journeys)
    assert len({row['core']['url'] for row in rows}) == 12
    assert {row['core']['url'] for row in rows} <= {row['url'] for row in inventory}
    all_source_ids, all_claim_ids = set(), set()
    source_count = claim_count = 0
    for row in rows:
        assert re.fullmatch(r'[a-z0-9-]+', row['id'])
        assert row['core']['authors'] == [] and row['core']['publisher'] == 'Leadership Centre', 'These twelve core pages have theory credits, not established individual article bylines'
        assert 80 <= len(row['account'].split()) <= 220
        assert row['primary_sources'] and row['comparison_notes'] and row['unresolved'] is not None
        sources = [row['core'], *row['primary_sources']]
        source_ids = {source['id'] for source in sources}
        assert len(source_ids) == len(sources) and not source_ids & all_source_ids
        all_source_ids |= source_ids
        for source in sources:
            url = urlsplit(source['url'])
            assert url.scheme in ['http', 'https'] and url.netloc
            assert source['title'] and source['locator'] and source['reading_status'] and source['rights']
        assert all(source['url'] != row['core']['url'] for source in row['primary_sources'])
        for claim in row['claims']:
            assert claim['id'] not in all_claim_ids
            all_claim_ids.add(claim['id'])
            assert claim['source_ids'] and set(claim['source_ids']) <= source_ids
            assert claim['locators'] and claim['text'] and claim.get('limit')
            assert claim['status'] in ['direct evidence', 'interpretation']
        use = row['practical_use']
        assert all(use[key] for key in ['question', 'when_useful', 'when_not', 'failure_case', 'check'])
        assert 3 <= len(use['steps']) <= 5
        source_count += len(sources)
        claim_count += len(row['claims'])
    public_packet = (SOURCE / 'evidence-packet.json').read_text(encoding='utf-8')
    assert not re.search(r'(?i)(C:[\\/]|OneDrive|sharepoint\.com|unsubscribe|Bearer\s|api[_-]?key)', public_packet), 'Keep private paths and account material out of public evidence'

    routes = [ROUTE] + [ROUTE + row['id'] + '/' for row in journeys]
    links_checked = 0
    for route in routes + ['/library/art-of-change-making/']:
        path = DOCS / route.strip('/') / 'index.html'
        html = path.read_text(encoding='utf-8')
        assert '<link rel="canonical" href="https://transduction.systems' + route + '"' in html
        assert 'aria-label="Open updates"' in html
        if route == ROUTE:
            assert 'Human editorial acceptance remains open' in html
        parsed = Page(); parsed.feed(html)
        for href in parsed.links:
            target = urlsplit(href)
            if target.scheme or target.netloc:
                assert target.scheme in ['https', 'http']
                continue
            destination = DOCS / unquote(target.path).lstrip('/') if target.path else path
            if target.path.endswith('/'):
                destination /= 'index.html'
            assert destination.is_file(), 'Missing internal target: ' + href
            if target.fragment and not target.fragment.startswith('view='):
                fragment = Page(); fragment.feed(destination.read_text(encoding='utf-8'))
                assert target.fragment in fragment.ids, href
            links_checked += 1
    status = json.loads((DOCS / 'library/art-of-change-making/review-status.json').read_text(encoding='utf-8'))
    assert status['new_core_accounts'] == 12 and status['total_core_accounts'] == 18 and status['queued_core_accounts'] == 55
    assert len(status['rows']) == 73 and sum(row['status'] == 'queued' for row in status['rows']) == 55
    catalogue = json.loads((DOCS / 'library/catalogue.json').read_text(encoding='utf-8'))['records']
    for row in rows:
        matches = [record for record in catalogue if record['url'].rstrip('/') == row['core']['url'].rstrip('/')]
        assert len(matches) == 1 and matches[0]['reading_url'] == ROUTE + '#' + row['id']
        assert matches[0]['authors'] == ['Leadership Centre'], 'Keep publisher distinct from discussed thinker or separate primary author'
    assert (SOURCE / 'evidence-packet.json').read_bytes() == (DOCS / 'library/art-of-change-making/stage2-evidence.json').read_bytes()

    portable = (DOCS / ROUTE.strip('/') / 'portable-guide.html').read_text(encoding='utf-8')
    parsed = Page(); parsed.feed(portable)
    assert not parsed.resources and not re.search(r'<script\b|@import|url\s*\(', portable, flags=re.I)
    assert '<meta name="tangle-export" content="offline">' in portable
    assert 'Read this route in this file' in portable
    assert not re.search(r'href="/', portable)
    OUT.mkdir(parents=True, exist_ok=True)
    fixture = OUT / 'publication-fixture'; fixture.mkdir(exist_ok=True)
    online_path = fixture / 'online.html'; offline_path = fixture / 'offline.html'; old_path = fixture / 'previously-injected.html'
    online_path.write_bytes((DOCS / ROUTE.strip('/') / 'index.html').read_bytes())
    offline_path.write_text(portable, encoding='utf-8')
    old_path.write_text(portable.replace('</head>', BEACON + '</head>'), encoding='utf-8')
    subprocess.run([sys.executable, str(ROOT / 'scripts/inject-visit-analytics.py'), str(fixture)], check=True)
    assert online_path.read_text(encoding='utf-8').count(BEACON) == 1
    for path in [offline_path, old_path]:
        assert path.read_text(encoding='utf-8') == portable and '<script' not in path.read_text(encoding='utf-8').lower()
    fixture_before = digest([online_path, offline_path, old_path])
    subprocess.run([sys.executable, str(ROOT / 'scripts/inject-visit-analytics.py'), str(fixture)], check=True)
    assert fixture_before == digest([online_path, offline_path, old_path])

    protected = [ROOT / 'data/public-data.json', DOCS / 'assets/public-data.json', DOCS / 'reading/whose-change-whose-evidence/index.html', DOCS / 'reading/whose-change-whose-evidence/portable-guide.html', ROOT / 'sources/change-readings/evidence-packet.json']
    generated = [DOCS / route.strip('/') / 'index.html' for route in routes]
    generated += [DOCS / ROUTE.strip('/') / 'portable-guide.html']
    generated += [DOCS / name for name in ['index.html', 'library/index.html', 'library/catalogue.json', 'library/art-of-change-making/index.html', 'library/art-of-change-making/stage2-evidence.json', 'library/art-of-change-making/stage2-journeys.json', 'library/art-of-change-making/review-status.json', 'journeys/index.html', 'updates/index.html', 'versions/index.html', 'sitemap.xml']]
    generated += [ROOT / 'documentation/NEXT_WORK.md', ROOT / 'documentation/TANGLE_STATE.md']
    before = digest(protected + generated)
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_change_readings_stage2.py')], check=True)
    after = digest(protected + generated)
    assert before == after, 'Supplement generation changed: ' + repr([path for path in before if before[path] != after[path]])
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_change_readings.py')], check=True)
    assert before == digest(protected + generated), 'First-guide rebuild must preserve the supplement and its register'
    # The graph release regenerates history after both guide projections. That
    # real build order must retain both companion blocks without repair later.
    from version_history import build as build_history
    build_history(ROOT, json.loads((DOCS / 'reader-edition.json').read_text(encoding='utf-8'))['reader_release'])
    assert before == digest(protected + generated), 'History rebuild must preserve both reading companions'
    result = {'status': 'passed', 'core_accounts_added': 12, 'practical_routes': 3, 'sources': source_count, 'scoped_claims': claim_count, 'internal_links_checked': links_checked, 'register': {'developed': 18, 'queued': 55, 'total': 73}, 'repeat_and_first_guide_composition': 'unchanged', 'canonical_graph_and_first_guide': 'byte hashes unchanged', 'portable_publication_fixtures': 3, 'automatic_resources_in_offline_export': 0, 'evidence_packet_sha256': hashlib.sha256((SOURCE / 'evidence-packet.json').read_bytes()).hexdigest()}
    (OUT / 'structure.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(result))


if __name__ == '__main__':
    main()
