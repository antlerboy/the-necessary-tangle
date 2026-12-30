#!/usr/bin/env python3
"""Check release 0.59 at its own position in the reversible chain."""
from apply_neighbourhoods_59 import (
    ROOT, DOCS, RELEASE, MARK, PACKET, MANIFEST, RESEARCH, PREVIOUS, REVIEW,
    load, encoded, fingerprint, post_sid, parse, restore, apply_packet, substantive)
from collections import Counter
import copy
import hashlib


def validate():
    data = load(ROOT / 'data/public-data.json')
    research, intake, packet, manifest = (load(RESEARCH), data['syscoi_intake'], load(PACKET), load(MANIFEST))
    marker = data[MARK]
    previous = restore(copy.deepcopy(data))
    assert data == load(DOCS / 'assets/public-data.json')
    assert previous['meta']['release'] == '0.58'
    assert data['meta']['release'] == data['syscoi_intake']['graph_release'] == RELEASE
    assert marker['research_sha256'] == fingerprint(research)
    assert marker['human_editorial_acceptance_changed'] is False
    assert data['canonical_redirects'] == previous['canonical_redirects']
    assert data['relation_types'] == previous['relation_types']
    assert data['meta']['surprise_me_eligible_count'] == data['meta']['public_entry_count']
    counts = {k: len(v) for k, v in marker['added_ids'].items()}
    assert counts == dict(nodes=186, profiles=346, edges=1129, sources=314, evidence=1832, journeys=0)
    for key in ('profiles', 'sources', 'evidence', 'edges', 'journeys'):
        assert previous[key] == data[key][:len(previous[key])], key
    changed = {r['id'] for r in marker['originals']['nodes']}
    developed = set(marker['added_ids']['profiles']) - set(marker['added_ids']['nodes'])
    assert len(changed) == 157 and len(developed) == 160 and changed <= developed
    # Three old catalogue records already promised a profile but had no profile row.
    assert developed - changed == {'publication_tyranny_of_structurelessness',
                                   'publication_epistemic_injustice', 'publication_syscoi_post_29197'}
    before, after = previous['relational_depth']['by_node'], data['relational_depth']['by_node']
    assert after.keys() - before.keys() == set(marker['added_ids']['nodes'])
    assert all(after[k]['semantic_connections'] for k in after.keys() - before.keys())
    assert all(after[k]['semantic_connections'] >= v['semantic_connections'] for k, v in before.items())
    closed = {k for k, v in before.items() if not v['semantic_connections'] and after[k]['semantic_connections']}
    assert len(closed) == 139
    assert len(after) == data['meta']['public_entry_count'] == 1567
    assert sum(bool(n['semantic_connections']) for n in after.values()) == 1207
    assert data['meta']['reader_connected_entry_count'] == len(after)
    replay = apply_packet(data, research, packet, manifest)
    for k in ('nodes','profiles','sources','evidence','edges','syscoi_intake'):
        assert replay[k] == data[k], k
    base = load(PREVIOUS / 'relationships.json')
    assert packet['edges'][:len(base['edges'])] == base['edges']
    assert manifest == load(PREVIOUS / 'intake.json')
    assert intake['manifest_sha256'] == hashlib.sha256(encoded(manifest).encode()).hexdigest()
    assert intake['relationship_packet_sha256'] == fingerprint(packet)
    register = load(DOCS / 'library/syscoi/intake.json')
    assert register.pop('observed_posts') == manifest['posts'] and register == intake
    assert load(DOCS / 'library/syscoi/audit.json') == intake['audit']
    assert load(DOCS / 'reader-edition.json')['graph_release'] == RELEASE
    reader = (DOCS / 'library/syscoi/index.html').read_text(encoding='utf-8')
    nodes = {n['id']:n for n in data['nodes']}
    assert Counter(nodes[k]['entity_type'] for k, v in after.items() if not v['semantic_connections']) == {
        'source':218, 'publication':99, 'person':26, 'corpus':10, 'comparator_corpus':4, 'collection':3}
    protected = 0
    for n in previous['nodes']:
        if n['id'] not in changed:
            assert nodes[n['id']] == n
            continue
        if n['status'] == 'accepted' or n.get('reviewed_by'):
            protected += 1
            for field in ('description', 'canonical_definition', 'public_stub_text'):
                assert nodes[n['id']].get(field) == n.get(field), (n['id'], field)
        for field in ('source_ids', 'aliases'):
            assert set(parse(n[field])) <= set(parse(nodes[n['id']][field]))

        for field in ('id', 'label', 'entity_type', 'status', 'review_status', 'reviewed_by', 'reviewed_at'):
            assert nodes[n['id']].get(field) == n.get(field)
    assert protected == 36
    profiles = {p['node_id']:p for p in data['profiles']}
    sources = {s['id']:s for s in data['sources']}
    for row in research['entries']:
        profile = profiles[row['id']]
        assert profile['review_status'] == REVIEW and not profile['reviewed_by']
        assert profile['canonical_definition'] == row['definition']
        assert profile['summary'] == row['summary']
        assert row['source_ids'] and all(s in sources for s in row['source_ids'])
    for sid in marker['added_ids']['sources']:
        assert sources[sid]['public_link_status'] == 'public_link'
        assert sources[sid]['review_status'] == REVIEW
    edges = {e['id']:e for e in data['edges']}
    proof = {r['id']:r for r in data['evidence']}
    posts = {p['post_id']:p for p in intake['posts']}
    observed = {p['post_id']:p for p in manifest['posts']}
    assert posts.keys() == observed.keys()
    assert {29812,29814}.isdisjoint(posts)
    assert len(posts) == 92 and intake['audit']['continuous_work_count'] == 71
    assert intake['audit']['continuous_edge_count'] == 191
    assert intake['audit']['further_connections'] == [29414,29430,29545,29688,29807,29810,29833,29902]
    assert len(packet['edges']) == len(base['edges']) + 37
    assert len(posts[29902]['edge_ids']) == 16 and len(posts[29833]['edge_ids']) == 12
    assert len({eid for r in posts.values() for eid in r['edge_ids']}) == intake['audit']['continuous_edge_count']
    for decision in packet['posts']:
        k = decision['post_id']
        post = posts[k]
        assert post['content_sha256'] == decision['content_sha256'] == observed[k]['content_sha256']
        assert post['atlas_id'] == decision.get('atlas_id')
        section = reader.split(f'id="connections-{k}"',1)[1].split('</section>',1)[0]
        if not post.get('atlas_id'):
            assert post['pending'] and not post['edge_ids']
            continue
        assert '/neighbourhoods/?entry=' + post['atlas_id'] + '"' in section
        assert post['atlas_id'] in nodes and post['edge_ids']
        # Bylines and other claims supported by this passage can accompany a direct substantive reading.
        assert any(post['atlas_id'] in (edges[k]['source'],edges[k]['target']) and substantive(edges[k])
                   for k in post['edge_ids'])
        for eid in post['edge_ids']:
            assert f'data-edge="{eid}"' in section
            assert any(proof[v]['source_id'] == post_sid(k) and
                       proof[v]['content_hash'] == post['content_sha256'] for v in parse(edges[eid]['evidence_ids']))
    for row in intake['audit']['earlier']:
        if row.get('atlas_id'):
            assert set(row['after']) == {e['id'] for e in data['edges'] if substantive(e) and
                                         row['atlas_id'] in (e['source'],e['target'])}
    assert intake['audit']['counts'] == {'connected here':54, 'existing route':9, 'already connected':1}
    assert intake['audit']['provisional_sessions'] == [29134]
    invitation = next(r for r in intake['audit']['earlier'] if r['post_id'] == 29134)
    signpost = edges[invitation['reading_route']]
    assert not invitation['after'] and invitation['status'] == 'existing route'
    assert signpost['relation_type'] == 'offers_reading_route_to' and not substantive(signpost)
    assert signpost['source'] == invitation['atlas_id'] and signpost['target'] == 'publication_fed_session_scopes'
    assert Counter(edges[k]['assertion_mode'] for k in marker['added_ids']['edges']) == {
        'asserted':659, 'interpreted':441, 'reported':29}
    members = research['members']
    assert Counter(m['status'] for m in members) == {'full':31, 'affiliate':20}
    assert [m['node_id'] for m in members] == marker['member_ids']
    assert len(set(marker['member_ids'])) == 51
    assert {e['source'] for e in edges.values() if e['relation_type'] == 'member_of'
            and e['target'] == 'organisation_ifsr'} == set(marker['member_ids'])
    assert sum(len(m['resources']) for m in members) == 120
    for m in members:
        k = m['node_id']
        assert k in profiles and m['question'] and m['resources']
        assert any(k in (e['source'], e['target']) and e['relation_type'] != 'member_of' and substantive(e)
                   for e in edges.values()), k
        for r in m['resources']:
            assert all(r[t].strip() for t in ('kind','title','description','locator'))
            assert sources[r['source_id']]['public_link_status'] == 'public_link'
        for field in ('source_id', 'directory_id'):
            assert sources[m[field]]['public_link_status'] == 'public_link'
    rules = {row['relation_type']:row for row in data['relation_types']}
    for spec in research['statements'] + packet['edges'][len(base['edges']):]:
        e = edges[spec['id']]
        assert e['claim_status'] == 'candidate' and e['connection_pass'] == MARK
        for k in ('source','target','relation_type','plain_phrase','scope_conditions','assertion_mode'):
            assert e[k] == spec[k], (spec['id'], k)
        assert e['directed'] == rules[e['relation_type']]['directed']
        assert e['relation_family'] == rules[e['relation_type']]['relation_family']
        assert len(spec['passages']) == len(parse(e['evidence_ids']))
        for ref, passage in zip(parse(e['evidence_ids']),spec['passages']):
            p = proof[ref]
            assert p['source_id'] == (passage.get('source_id') or post_sid(passage['post_id']))
            assert p['public_evidence_status'] == 'public' and p['review_status'] == REVIEW
            assert p['locator'] == passage['locator'] and p['url'] == passage['url']
        if rules[e['relation_type']]['strict_dependency'] == 'yes':
            assert e['assertion_mode'] == 'interpreted' and e['dependency_kind']
    assert edges['e58_jackson_objection']['assertion_mode'] == 'reported'
    assert edges['e58_checkland_reply']['target'] == 'person_michael_c_jackson'
    assert edges['e58_weak_emergence']['source'] == edges['e58_intrinsic_emergence']['source'] == 'concept_emergence'
    for key in marker['added_ids']['profiles']:
        text = (DOCS / 'entries' / key / 'index.html').read_text(encoding='utf-8')
        assert '/neighbourhoods/?entry=' + key in text
        if key in marker['member_ids']:
            assert '/neighbourhoods/societies/?member=' + key in text
    assert 'Follow the invitation' in reader and 'Examine the session descriptions' in reader
    for suffix in ['societies', 'counting', 'variety']:
        sitemap = (DOCS / 'sitemap.xml').read_text(encoding='utf-8')
        assert sitemap.count('<loc>https://transduction.systems/neighbourhoods/' + suffix + '/</loc>') == 1
    reading = (DOCS / research['release_route'].strip('/') / 'index.html').read_text(encoding='utf-8')
    for part in ('view=paths', 'view=clusters', 'support=source', 'omit=', 'over=subject',
                 '/neighbourhoods/societies/', '/neighbourhoods/counting/', '/neighbourhoods/variety/',
                 '1,129', '139', '360'):
        assert part in reading, part
    assert reading.count('href="' + research['route'] + '"') == 1
    print('0.59: restored and replayed graph, located statements, preserved review states, and full SysCoI register checked.')


if __name__ == '__main__':
    validate()
