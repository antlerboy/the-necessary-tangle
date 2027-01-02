#!/usr/bin/env python3
"""Check new observations, located relationships, reversibility and preserved history."""
import copy
from apply_syscoi_intake_61 import ROOT, DOCS, load, restore, fingerprint, substantive, MARK, RELEASE
data = load(ROOT / 'data/public-data.json')
previous = restore(copy.deepcopy(data))
assert previous['meta']['release'] == '0.60'
assert data['meta']['release'] == RELEASE
assert data[MARK]['baseline_sha256'] == fingerprint(previous)
assert data[MARK]['human_editorial_acceptance_changed'] is False
old, new = previous['syscoi_intake'], data['syscoi_intake']
assert new['post_count'] == old['post_count'] + 2
assert new['audit']['continuous_work_count'] == old['audit']['continuous_work_count'] + 2
assert new['audit']['continuous_edge_count'] == old['audit']['continuous_edge_count'] + 3
assert new['audit']['provisional_sessions'] == old['audit']['provisional_sessions']
posts = {p['post_id']:p for p in new['posts']}
edges = {e['id']:e for e in data['edges']}
proofs = {p['id']:p for p in data['evidence']}
nodes = {n['id']:n for n in data['nodes']}
for k in (29911,29913):
    p = posts[k]
    assert p['atlas_id'] == 'publication_syscoi_post_' + str(k)
    assert p['atlas_id'] in nodes and len(p['edge_ids']) == 2
    assert all(substantive(edges[e]) and p['atlas_id'] in (edges[e]['source'],edges[e]['target']) for e in p['edge_ids'])
    assert all(proofs[e]['content_hash'] == p['content_sha256'] for e in p['evidence_ids'])
assert edges['e_syscoi_29911_vsm_61']['target'] == 'method_or_methodology_viable_system_model_vsm'
assert edges['e_syscoi_29913_governors_61']['target'] == 'technology_machine_governors'
assert 'e_syscoi_29913_29911_regulation_61' in posts[29911]['edge_ids'] and 'e_syscoi_29913_29911_regulation_61' in posts[29913]['edge_ids']
assert {29812,29814,29879}.isdisjoint(posts)
assert previous['canonical_redirects'] == data['canonical_redirects']
assert previous['relation_types'] == data['relation_types']
for kind in ('nodes','edges','evidence','profiles'):
    assert not data[MARK]['originals'][kind], kind
register = load(DOCS / 'library/syscoi/intake.json')
register.pop('observed_posts')
assert register == new
print('Release 0.61 source, evidence, comparison and preservation checks passed')
