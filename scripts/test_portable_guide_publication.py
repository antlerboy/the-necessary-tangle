#!/usr/bin/env python3
"""Check the real publication transform preserves the portable guide's privacy."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
OUTPUT = ROOT / 'validation/change-readings'
FIXTURE = OUTPUT / 'portable-publication-fixture'
FIXTURE.mkdir(parents=True, exist_ok=True)
TAG = '<script defer src="https://transduction.systems/events/analytics.js"></script>'
MARKER = '<meta name="tangle-export" content="offline">'
online = (DOCS / 'reading/whose-change-whose-evidence/index.html').read_text(encoding='utf-8')
portable = (DOCS / 'reading/whose-change-whose-evidence/portable-guide.html').read_text(encoding='utf-8')
assert MARKER in portable and '<script' not in portable.lower()
assert '<link rel="icon"' not in portable
styles = '\n'.join(re.findall(r'<style>(.*?)</style>', portable, flags=re.S))
assert not re.search(r'url\s*\(|@import', styles, flags=re.I), 'Offline styles must not fetch resources'
paths = [FIXTURE / name for name in ['online.html', 'offline.html', 'previously-injected-offline.html']]
for file, content in zip(paths, [online, portable, portable.replace('</head>', TAG + '</head>', 1)]):
    file.write_text(content, encoding='utf-8')
command = [sys.executable, str(ROOT / 'scripts/inject-visit-analytics.py'), str(FIXTURE)]
subprocess.run(command, check=True)
assert paths[0].read_text(encoding='utf-8').count(TAG) == 1, 'Existing online analytics must remain'
for file in paths[1:]:
    assert file.read_text(encoding='utf-8') == portable, 'Publication changed the offline export'
    assert '<script' not in file.read_text(encoding='utf-8').lower()
first = [hashlib.sha256(file.read_bytes()).hexdigest() for file in paths]
subprocess.run(command, check=True)
assert first == [hashlib.sha256(file.read_bytes()).hexdigest() for file in paths], 'Publication transform is not idempotent'
report = {'status': 'passed', 'online_page': 'one existing visit beacon', 'offline_export': 'no scripts, icon fetch, or CSS resource requests', 'previously_injected_export': 'known beacon removed', 'repeat_transform': 'unchanged', 'fixture_count': len(paths)}
(OUTPUT / 'portable-publication.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
print(json.dumps(report))
