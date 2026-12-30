#!/usr/bin/env python3
"""Match the published neighbourhoods to the checked-out sources and the actual reader graph."""
import argparse
import hashlib
import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from urllib.request import Request, urlopen

from build_neighbourhoods import ROOT, SRC, DOCS, project
from build_neighbourhood_supplements import DIRECTORY, COUNTING, VARIETY, directory_data, directory, counting, variety
from build_syscoi_intake import encoded

BASE = 'https://transduction.systems'


def digest(value):
    return hashlib.sha256(value).hexdigest()


def index(rows, key='id'):
    items = {r[key]: r for r in rows}
    assert len(items) == len(rows), 'Duplicate ' + key
    return items


def verify(read, commit=None):
    hashes = {}

    def fetch(route):
        body = read(route)
        hashes[route] = digest(body)
        return body

    def get(route):
        return json.loads(fetch(route))

    def text(route):
        return fetch(route).decode('utf-8').replace('\r\n', '\n')

    if commit:
        deployment = get('/deployment.json')
        assert deployment['commit'] == commit, 'Different commit on the public site'
    edition = get('/reader-edition.json')
    graph = get('/assets/public-data.json')
    network = get('/neighbourhoods/network.json')
    public = get('/library/syscoi/intake.json')
    audit = get('/library/syscoi/audit.json')
    source = ROOT / 'sources/syscoi'
    manifest = json.loads((source / 'intake.json').read_text(encoding='utf-8'))
    packet = json.loads((source / 'relationships.json').read_text(encoding='utf-8'))
    release = graph['meta']['release']
    if commit:
        assert deployment['graph_release'] == deployment['release'] == release
        assert deployment['reader_release'] == edition['reader_release']
    assert network['release'] == edition['graph_release'] == public['graph_release'] == release
    assert audit['release'] == packet['release'] == release
    assert network == project(graph), 'Published neighbourhoods differ from the public graph'
    assert public.pop('observed_posts') == manifest['posts']
    assert graph['syscoi_intake'] == public and public['audit'] == audit
    assert public['manifest_sha256'] == digest(encoded(manifest).encode())
    assert public['relationship_packet_sha256'] == digest(json.dumps(packet, sort_keys=True, ensure_ascii=False).encode())
    # The publisher and the separate live job both have the source files.
    # Only the publisher has the generated site on disk.
    marker = graph['neighbourhoods_59']
    research = json.loads((SRC / 'research-59.json').read_text(encoding='utf-8'))
    assert marker['research_sha256'] == digest(json.dumps(research, sort_keys=True, ensure_ascii=False).encode())
    assert not marker['human_editorial_acceptance_changed']
    members = directory_data(graph, ROOT)
    sources = index(graph['sources'])
    pages = {k: text(k) for k in ('/neighbourhoods/', DIRECTORY, COUNTING, VARIETY)}
    main = pages['/neighbourhoods/']
    assert 'data-release="' + release + '"' in main
    assert '/neighbourhoods/network.json?v=' + hashes['/neighbourhoods/network.json'][:12] in main
    for script, targets in {
        'model.js': [main], 'route-views.js': [main], 'reader.js': [main], 'reader.css': pages.values(),
        'societies.js': [pages[DIRECTORY]], 'counting.js': [pages[COUNTING]], 'variety.js': [pages[VARIETY]],
    }.items():
        route = '/neighbourhoods/' + script
        assert text(route) == (SRC / script).read_text(encoding='utf-8'), route
        assert all(route + '?v=' + hashes[route][:12] in html for html in targets), route
    assert directory(members, sources, network) in pages[DIRECTORY], 'Membership or resources differ'
    assert counting(sources, SRC) in pages[COUNTING] and variety(sources, SRC) in pages[VARIETY]
    assert (SRC / 'reading-59.html').read_text(encoding='utf-8').strip() in text(research['release_route'])
    posts = index(public['posts'], 'post_id')
    decisions = index(packet['posts'], 'post_id')
    observed = index(manifest['posts'], 'post_id')
    assert posts.keys() == decisions.keys() == observed.keys()
    assert len(posts) == public['post_count'] == audit['intake_count']
    nodes, edges = index(network['nodes']), index(network['edges'])
    evidence = index(graph['evidence'])
    supported = defaultdict(set)
    located = index(network['evidence'])
    for claim in packet['edges'] + research['statements']:
        key = claim['id']
        edge = edges[key]
        for field in ('source', 'target', 'relation_type', 'plain_phrase', 'scope_conditions', 'assertion_mode'):
            assert edge[field] == claim[field], (key, field)
        for p in claim['passages']:
            k = p.get('post_id')
            if k is not None:
                supported[k].add(key)
            sid = f'src_syscoi_post_{k}' if k is not None else p['source_id']
            assert any(v in located and evidence[v]['source_id'] == sid and
                       located[v]['locator'] == p['locator'] and located[v]['url'] == p['url'] and
                       evidence[v]['locator'] == p['locator'] and evidence[v]['url'] == p['url'] and
                       evidence[v]['public_evidence_status'] == 'public' and
                       (k not in posts or evidence[v]['content_hash'] == observed[k]['content_sha256'])
                       for v in edge['evidence_ids']), (key, sid)
    works, claims, pending = set(), set(), []
    for k, row in posts.items():
        assert row['content_sha256'] == observed[k]['content_sha256'] == decisions[k]['content_sha256'], k
        assert row['atlas_id'] == decisions[k].get('atlas_id'), k
        assert set(row['edge_ids']) == supported[k], k
        work = row['atlas_id']
        if not work:
            assert row['pending'] and not supported[k], k
            pending.append(k)
            continue
        assert work in nodes and any(work in (edges[x]['source'], edges[x]['target']) for x in supported[k]), k
        assert set(row['evidence_ids']) == {v for x in supported[k] for v in edges[x]['evidence_ids']
                                            if evidence[v]['source_id'] == row['source_id']}, k
        works.add(work)
        claims.update(supported[k])
    assert len(works) == audit['continuous_work_count'] and len(claims) == audit['continuous_edge_count']
    if commit:
        assert json.loads(read('/deployment.json')) == deployment, 'Deployment changed during the check'
    return dict(commit=commit, graph_release=release, reader_release=edition['reader_release'],
                public_entries=len(nodes), observed_posts=len(posts), works=len(works), statements=len(claims),
                further_connections=audit.get('further_connections', []),
                provisional_sessions=audit.get('provisional_sessions', []),
                research_sha256=marker['research_sha256'], research_statements=len(research['statements']),
                public_relationships=len(edges), member_organisations=len(members),
                directory_resources=sum(len(m['resources']) for m in members),
                pending=sorted(pending), earlier_needing_reading=sorted(p['post_id'] for p in audit['earlier']
                                                                      if p['status'] == 'needs reading'),
                manifest_sha256=public['manifest_sha256'], relationship_packet_sha256=public['relationship_packet_sha256'],
                public_files_sha256=hashes)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--live', metavar='COMMIT', help='Check the public URLs against this exact deployed revision')
    commit = parser.parse_args().live
    if commit is not None and not re.fullmatch('[a-f0-9]{40}', commit):
        parser.error('Supply the full expected commit')

    def read(route):
        if not commit:
            path = DOCS / route.lstrip('/')
            return (path / 'index.html' if route.endswith('/') else path).read_bytes()
        with urlopen(Request(BASE + route, headers={'Cache-Control': 'no-cache'}), timeout=60) as response:
            assert response.status == 200 and response.url == BASE + route, route
            return response.read()

    result = verify(read, commit)
    if commit:
        result.update(base=BASE, checked_at=datetime.now(timezone.utc).isoformat())
        out = ROOT / 'validation/neighbourhoods'
        out.mkdir(parents=True, exist_ok=True)
        (out / 'live.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print('LIVE_NEIGHBOURHOODS' if commit else 'BUILT_NEIGHBOURHOODS', json.dumps(result))


if __name__ == '__main__':
    main()
