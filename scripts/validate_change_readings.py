#!/usr/bin/env python3
"""Check source, route, catalogue, and evidence boundaries for the change reader."""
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
SOURCE = ROOT / 'sources/change-readings'
ROUTES = ['/reading/whose-change-whose-evidence/', '/library/art-of-change-making/']


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.ids, self.duplicates = [], set(), []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            if attrs['id'] in self.ids:
                self.duplicates.append(attrs['id'])
            self.ids.add(attrs['id'])
        if tag == 'a':
            assert attrs.get('href'), 'Navigation anchor missing href'
            self.links.append(attrs['href'])


def main():
    packet = json.loads((SOURCE / 'evidence-packet.json').read_text(encoding='utf-8'))
    inventory = json.loads((SOURCE / 'article-inventory.json').read_text(encoding='utf-8'))
    manifest = json.loads((DOCS / 'library/art-of-change-making/manifest.json').read_text(encoding='utf-8'))
    catalogue = json.loads((DOCS / 'library/catalogue.json').read_text(encoding='utf-8'))
    assert len(packet['records']) == len(packet['journey']['steps']) == 6
    assert len({x['id'] for x in packet['records']}) == 6
    assert len(inventory['items']) == len({x['url'] for x in inventory['items']}) == 73
    assert sum(x['fetch_status'] != 'fetched' for x in inventory['items']) == 3
    assert manifest['graph_changes'] == 0 and manifest['guide_edition'] == '1.0'
    assert manifest['full_primary_readings'] == 2 and manifest['partial_primary_readings'] == 4
    for source, output in [('evidence-packet.json', 'evidence.json'), ('article-inventory.json', 'inventory.json'), ('availability.json', 'availability.json')]:
        assert (SOURCE / source).read_bytes() == (DOCS / 'library/art-of-change-making' / output).read_bytes()
    urls = [row['url'].rstrip('/') for row in catalogue['records']]
    for row in inventory['items']:
        assert urls.count(row['url'].rstrip('/')) == 1, row['url']
        record = next(item for item in catalogue['records'] if item['url'].rstrip('/') == row['url'].rstrip('/'))
        assert record['authors'] == ['Leadership Centre'], 'Keep publisher and primary authors separate'
    for row in packet['records']:
        assert row['core']['url'] != row['primary']['url']
        for source in [row['core'], row['primary']]:
            assert source['url'].startswith(('https://', 'http://')) and source['locator'] and source['access']
        assert row['primary']['rights'] and row['limit'] and row['task']
    checked = 0
    for route in ROUTES:
        file = DOCS / route.strip('/') / 'index.html'
        text = file.read_text(encoding='utf-8')
        assert 'https://transduction.systems' + route in text
        assert 'aria-label="Open updates"' in text
        parsed = Links(); parsed.feed(text)
        assert not parsed.duplicates, parsed.duplicates
        for href in parsed.links:
            target = urlsplit(href)
            if target.scheme or target.netloc:
                assert target.scheme in ['http', 'https'], href
                continue
            path = unquote(target.path)
            destination = DOCS / path.lstrip('/') if path else file
            if path.endswith('/') or path == '':
                if path:
                    destination /= 'index.html'
            assert destination.is_file(), 'Missing internal destination: ' + href
            # The home app owns its hash router; ordinary fragments must resolve.
            if target.fragment and not target.fragment.startswith('view='):
                target_parser = Links(); target_parser.feed(destination.read_text(encoding='utf-8'))
                assert target.fragment in target_parser.ids, 'Missing fragment: ' + href
            checked += 1
    for route in ROUTES:
        assert 'https://transduction.systems' + route in (DOCS / 'sitemap.xml').read_text(encoding='utf-8')
    guide = (DOCS / 'reading/whose-change-whose-evidence/index.html').read_text(encoding='utf-8')
    for row in packet['records']:
        assert 'id="' + row['id'] + '"' in guide
        assert row['core']['url'] in guide and row['primary']['url'] in guide
    assert 'Fictional case:' in guide and 'Curator review remains open' in guide
    assert len(re.findall('class="source-detail"', guide)) == 12
    portable = (DOCS / 'reading/whose-change-whose-evidence/portable-guide.html').read_text(encoding='utf-8')
    assert '<style>' in portable and not re.search(r'href="/', portable)
    assert not re.search(r'<script\b', portable)
    assert '<meta name="tangle-export" content="offline">' in portable
    assert '<link rel="icon"' not in portable
    assert 'href="#needs"' in portable
    for route in ['entries/', 'journeys/', '42/', 'saidtosomeone/', 'systems-thinking/practice/']:
        assert (DOCS / route / 'index.html').is_file(), route
    generated = [DOCS / route.strip('/') / name for route, names in [
        (ROUTES[0], ['index.html', 'portable-guide.html']),
        (ROUTES[1], ['index.html', 'evidence.json', 'inventory.json', 'availability.json', 'manifest.json'])
    ] for name in names]
    generated += [DOCS / name for name in ['index.html', 'library/index.html', 'library/catalogue.json', 'journeys/index.html', 'updates/index.html', 'versions/index.html', 'sitemap.xml']]
    generated += [ROOT / name for name in ['documentation/NEXT_WORK.md', 'documentation/TANGLE_STATE.md', 'documentation/feedback-ledger.md', 'data/public-data.json']]
    before = {str(file): hashlib.sha256(file.read_bytes()).hexdigest() for file in generated}
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_change_readings.py')], check=True)
    after = {str(file): hashlib.sha256(file.read_bytes()).hexdigest() for file in generated}
    assert before == after, 'Second generation changed files: ' + repr([name for name in before if before[name] != after[name]])
    result = {'status': 'passed', 'guide_readings': 6, 'source_disclosures': 12, 'inventory_records': 73, 'initial_failed_source_destinations_recorded': 3, 'internal_links_checked': checked, 'idempotence': 'all generated files and canonical data unchanged on repeat', 'source_packet_sha256': hashlib.sha256((SOURCE / 'evidence-packet.json').read_bytes()).hexdigest()}
    out = ROOT / 'validation/change-readings'; out.mkdir(parents=True, exist_ok=True)
    (out / 'structure.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(result))


if __name__ == '__main__':
    main()
