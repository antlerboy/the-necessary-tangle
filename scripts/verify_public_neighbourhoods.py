#!/usr/bin/env python3
"""Match the published neighbourhoods to the checked-out sources and the actual reader graph."""
import argparse
import hashlib
import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from urllib.request import Request, urlopen

from build_neighbourhoods import ROOT, DOCS, project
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

    def get(route):
        body = read(route)
        hashes[route] = digest(body)
        return json.loads(body)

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
    posts = index(public['posts'], 'post_id')
    decisions = index(packet['posts'], 'post_id')
    observed = index(manifest['posts'], 'post_id')
    assert posts.keys() == decisions.keys() == observed.keys()
    assert len(posts) == public['post_count'] == audit['intake_count']
    nodes, edges = index(network['nodes']), index(network['edges'])
    evidence = index(graph['evidence'])
    supported = defaultdict(set)
    for claim in packet['edges']:
        key = claim['id']
        edge = edges[key]
        for field in ('source', 'target', 'relation_type', 'plain_phrase', 'scope_conditions', 'assertion_mode'):
            assert edge[field] == claim[field], (key, field)
        for p in claim['passages']:
            k = p['post_id']
            supported[k].add(key)
            assert any(evidence[v]['source_id'] == f'src_syscoi_post_{k}' and
                       evidence[v]['locator'] == p['locator'] and evidence[v]['url'] == p['url'] and
                       evidence[v]['public_evidence_status'] == 'public' and
                       (k not in posts or evidence[v]['content_hash'] == observed[k]['content_sha256'])
                       for v in edge['evidence_ids']), (key, k)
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
            return (DOCS / route.lstrip('/')).read_bytes()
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
