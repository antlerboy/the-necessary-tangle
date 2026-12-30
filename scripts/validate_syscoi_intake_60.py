#!/usr/bin/env python3
"""Verify that the new source observations are connected and earlier work is unchanged."""
from apply_syscoi_intake_60 import ROOT, DOCS, load, restore, fingerprint, substantive, parse, MARK, RELEASE
data = load(ROOT / 'data/public-data.json')
previous = restore(__import__('copy').deepcopy(data))
assert previous['meta']['release'] == '0.59'
assert data['meta']['release'] == RELEASE
assert data[MARK]['baseline_sha256'] == fingerprint(previous)
assert data[MARK]['human_editorial_acceptance_changed'] is False
old = previous['syscoi_intake']
new = data['syscoi_intake']
assert new['post_count'] == old['post_count'] + 2
assert new['audit']['continuous_work_count'] == old['audit']['continuous_work_count'] + 2
assert new['audit']['continuous_edge_count'] == old['audit']['continuous_edge_count'] + 2
assert new['audit']['provisional_sessions'] == old['audit']['provisional_sessions']
posts = {p['post_id']:p for p in new['posts']}
edges = {e['id']:e for e in data['edges']}
proofs = {p['id']:p for p in data['evidence']}
nodes = {n['id']:n for n in data['nodes']}
assert posts[29907]['atlas_id'] == 'publication_fpcs_036'
assert 'publication_syscoi_post_29907' not in nodes
for k in (29905,29907):
    p = posts[k]
    assert p['atlas_id'] in nodes and p['edge_ids']
    assert any(substantive(edges[e]) and p['atlas_id'] in (edges[e]['source'],edges[e]['target']) for e in p['edge_ids'])
    assert all(proofs[e]['content_hash'] == p['content_sha256'] for e in p['evidence_ids'])
assert 'e_syscoi_29905_collective_learning_60' in posts[29807]['edge_ids']
assert {29812,29814}.isdisjoint(posts)
assert previous['canonical_redirects'] == data['canonical_redirects']
assert previous['relation_types'] == data['relation_types']
for kind in ('nodes','edges','evidence','profiles'):
    assert not data[MARK]['originals'][kind], kind
register = load(DOCS / 'library/syscoi/intake.json')
register.pop('observed_posts')
assert register == new
print('Release 0.60 source, identity, evidence, reversibility and preservation checks passed')
