#!/usr/bin/env python3
"""Check release 0.58 at its own position in the reversible chain."""
from apply_neighbourhoods_58 import (
    ROOT, DOCS, RELEASE, MARK, PACKET, MANIFEST, RESEARCH, PREVIOUS, REVIEW,
    load, encoded, fingerprint, post_sid, parse, restore, apply_packet, substantive)
import copy
import hashlib


def validate():
    data = load(ROOT / 'data/public-data.json')
    research, intake, packet, manifest = (load(RESEARCH), data['syscoi_intake'], load(PACKET), load(MANIFEST))
    marker = data[MARK]
    previous = restore(copy.deepcopy(data))
    assert data == load(DOCS / 'assets/public-data.json')
    assert previous['meta']['release'] == '0.57'
    assert data['meta']['release'] == data['syscoi_intake']['graph_release'] == RELEASE
    assert marker['research_sha256'] == fingerprint(research)
    assert marker['human_editorial_acceptance_changed'] is False
    assert data['canonical_redirects'] == previous['canonical_redirects']
    assert data['relation_types'] == previous['relation_types']
    assert data['meta']['surprise_me_eligible_count'] == data['meta']['public_entry_count']
    assert data['meta']['public_entry_count'] == previous['meta']['public_entry_count'] + 21
    assert [len(marker['added_ids'][k]) for k in ('nodes','profiles','edges','sources')] == [19,52,204,42]
    changed = {r['id'] for r in marker['originals']['nodes']}
    assert len(changed) == 33 and changed >= {
        'resource_sp26_70ea58555bf5f8be','comparator_corpus_scio_sysbok',
        'comparator_corpus_cybernetics_society_education_package'}
    assert len(previous['edges']) + 204 == len(data['edges'])
    assert len(marker['added_ids']['evidence']) == 233
    before, after = previous['relational_depth']['by_node'], data['relational_depth']['by_node']
    isolated = {k for k, v in before.items() if not v['visible_connections']}
    assert len(isolated) == 33
    assert all(after[k]['semantic_connections'] for k in after.keys() - before.keys())
    assert all(after[k]['semantic_connections'] >= v['semantic_connections'] for k, v in before.items())
    formerly_empty = {k for k, v in previous['relational_depth']['by_node'].items() if v['connection_band']=='unconnected'}
    assert formerly_empty == isolated | {'concept_unfix_system'}
    assert all(after[k]['semantic_connections'] for k in formerly_empty)
    assert after['person_john_mingers']['semantic_connections'] >= 2
    assert len(after) == 1381 and sum(bool(n['semantic_connections']) for n in after.values()) == 882
    assert data['meta']['reader_connected_entry_count'] == data['meta']['public_entry_count']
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
    for n in marker['originals']['nodes']:
        for field in ('id', 'label', 'entity_type', 'status', 'review_status', 'reviewed_by', 'reviewed_at'):
            assert nodes[n['id']].get(field) == n.get(field)
    edges = {e['id']:e for e in data['edges']}
    proof = {r['id']:r for r in data['evidence']}
    posts = {p['post_id']:p for p in intake['posts']}
    observed = {p['post_id']:p for p in manifest['posts']}
    assert posts.keys() == observed.keys()
    assert {29812,29814}.isdisjoint(posts)
    assert len(posts[29902]['edge_ids']) == 7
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
    assert {r['post_id'] for r in intake['audit']['earlier'] if r['status']=='needs reading'} == {29134}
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
    reading = (DOCS / research['release_route'].strip('/') / 'index.html').read_text(encoding='utf-8')
    assert 'lens=challenge' in reading and f'All {len(isolated)} entries' in reading
    assert reading.count('href="' + research['route'] + '"') == 1
    print('0.58: restored and replayed graph, located statements, preserved review states, and full SysCoI register checked.')


if __name__ == '__main__':
    validate()
