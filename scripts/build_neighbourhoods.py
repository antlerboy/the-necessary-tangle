#!/usr/bin/env python3
"""Rebuild the neighbourhood reader from the *last* graph in the release chain."""
import hashlib
import html
import json
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from build_neighbourhood_supplements import directory_data, pages

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'sources/neighbourhoods'
DOCS = ROOT / 'docs'
OUT = DOCS / 'neighbourhoods'


def values(value):
    return value if isinstance(value, list) else json.loads(value or '[]')


def public_url(value):
    url = urlsplit(value or '')
    return value if url.scheme in ('http', 'https') and url.hostname else ''


def fields(item, keys):
    return {k: item[k] for k in keys.split() if item.get(k) is not None and item[k] != ''}


def project(g):
    redirects = g['canonical_redirects']

    def canonical(key):
        seen = set()
        while key in redirects and redirects[key] != key:
            assert key not in seen, key
            seen.add(key)
            key = redirects[key]
        return key

    nodes, edges = [], []
    profiles = {p['node_id']: p for p in g['profiles']}
    members = {m['node_id']: m['name'] for m in directory_data(g, ROOT)}
    for n in g['nodes']:
        if n['public_visibility'] != 'public' or canonical(n['id']) != n['id']:
            continue
        node = fields(n, 'id label entity_type public_visibility')
        node['definition'] = n.get('canonical_definition') or n.get('description') or n.get('public_stub_text', '')
        node['aliases'] = values(n.get('aliases'))
        if n['id'] in members:
            node['member'] = members[n['id']]
        profile = profiles.get(n['id'])
        if profile and profile.get('connection_pass') == 'neighbourhoods_59':
            node['definition'] = profile['canonical_definition']
            node['reading'] = ' '.join([profile['summary'], profile['why_it_matters'],
                                        *values(profile['key_distinctions']), *values(profile['practice_connections'])])
        nodes.append(node)
    ids = {n['id'] for n in nodes}
    assert len(ids) == len(nodes) == g['meta']['public_entry_count']
    used_sources, used_evidence = set(), set()
    for e in g['edges']:
        source, target = canonical(e['source']), canonical(e['target'])
        if source == target or source not in ids or target not in ids:
            continue
        row = fields(e, 'id relation_type relation_family plain_phrase directed scope_conditions '
                     'claim_status assertion_mode public_review_label source_locator')
        row.update(source=source, target=target, source_ids=values(e.get('source_ids')),
                   evidence_ids=values(e.get('evidence_ids')))
        used_sources.update(row['source_ids'])
        used_evidence.update(row['evidence_ids'])
        edges.append(row)
    evidence, sources = [], []
    for r in g['evidence']:
        if r['id'] not in used_evidence or r.get('public_evidence_status') != 'public':
            continue
        proof = fields(r, 'id source_id locator')
        proof['url'] = public_url(r.get('url'))
        used_sources.add(r['source_id'])
        evidence.append(proof)
    for r in g['sources']:
        if r['id'] not in used_sources:
            continue
        source = fields(r, 'id title')
        if r.get('doi', '').strip().startswith('10.') and r.get('public_link_status') == 'public_link':
            source['doi'] = r['doi'].strip().lower()
        if r.get('public_link_status') == 'public_link':
            source['url'] = public_url(r.get('url'))
        sources.append(source)
    return dict(release=g['meta']['release'], nodes=nodes, edges=edges, evidence=evidence,
                sources=sources, canonical_redirects={k: canonical(k) for k in redirects if canonical(k) in ids},
                relation_types=[fields(t, 'relation_type relation_family plain_phrase directed strict_dependency')
                                for t in g['relation_types']])


def main():
    g = json.loads((ROOT / 'data/public-data.json').read_text(encoding='utf-8'))
    view = project(g)
    OUT.mkdir(parents=True, exist_ok=True)
    for file in ['model.js', 'route-views.js', 'reader.js', 'reader.css', 'societies.js', 'counting.js', 'variety.js']:
        shutil.copyfile(SRC / file, OUT / file)
    raw = json.dumps(view, ensure_ascii=False, separators=(',', ':'))
    (OUT / 'network.json').write_text(raw + '\n', encoding='utf-8', newline='\n')
    text = (SRC / 'index.html').read_text(encoding='utf-8')
    for key, file in [('network', OUT / 'network.json'), ('style', OUT / 'reader.css'), ('reader', OUT / 'reader.js'),
                      ('model', OUT / 'model.js'), ('views', OUT / 'route-views.js'), ('dependency', DOCS / 'assets/dependency-model.js')]:
        text = text.replace('{{' + key + '}}', hashlib.sha256(file.read_bytes()).hexdigest()[:12])
    text = text.replace('{{release}}', html.escape(view['release']))
    assert '{{' not in text
    (OUT / 'index.html').write_text(text, encoding='utf-8', newline='\n')
    for route, content in pages(g, view, SRC, OUT).items():
        folder = DOCS / route.strip('/')
        folder.mkdir(exist_ok=True, parents=True)
        (folder / 'index.html').write_text(content, encoding='utf-8', newline='\n')
    print('Neighbourhoods', view['release'], len(view['nodes']), 'public entries,', len(view['edges']),
          'statements between distinct public entries.')


if __name__ == '__main__':
    main()
