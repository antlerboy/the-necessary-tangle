#!/usr/bin/env python3
import copy, hashlib
from apply_syscoi_intake_57 import *
data=load(DOCS/'assets/public-data.json')
packet=load(PACKET)
manifest=load(MANIFEST)
intake=load(DOCS/'library/syscoi/intake.json')
assert data['meta']['release']==RELEASE==intake['graph_release']
assert intake.pop('observed_posts')==manifest['posts']
assert intake==data['syscoi_intake']
assert intake['manifest_sha256']==hashlib.sha256(encoded(manifest).encode()).hexdigest()
assert intake['relationship_packet_sha256']==fingerprint(packet)
assert load(DOCS/'library/syscoi/audit.json')==intake['audit']
assert load(DOCS/'reader-edition.json')['graph_release']==RELEASE
assert len(intake['posts'])==len(manifest['posts'])
nodes={n['id']:n for n in data['nodes']}
edges={e['id']:e for e in data['edges']}
evidence={e['id']:e for e in data['evidence']}
posts={r['post_id']:r for r in intake['posts']}
observed={r['post_id']:r for r in manifest['posts']}
legacy={r['post_id']:r for r in packet['legacy_review']}
reader=(DOCS/'library/syscoi/index.html').read_text(encoding='utf-8')
for decision in packet['posts']:
    k=decision['post_id']; post=posts[k]
    assert post['content_sha256']==decision['content_sha256']==observed[k]['content_sha256']
    assert post['atlas_id']==decision.get('atlas_id')
    section=reader.split(f'id="connections-{k}"',1)[1].split('</section>',1)[0]
    if post['atlas_id']:
        assert post['atlas_id'] in nodes and post['edge_ids']
        assert '/#view=item&amp;id='+post['atlas_id']+'"' in section
        assert any(post['atlas_id'] in (edges[e]['source'],edges[e]['target']) and substantive(edges[e]) for e in post['edge_ids'])
        for eid in post['edge_ids']:
            assert f'data-edge="{eid}"' in section
            assert any(evidence[x]['source_id']==post_sid(k) and evidence[x]['content_hash']==post['content_sha256'] for x in parse(edges[eid]['evidence_ids']))
    else:
        assert post['pending'] and not post['edge_ids']
for e in packet['edges']:
    actual=edges[e['id']]
    for field in ('source','target','relation_type','plain_phrase','scope_conditions','assertion_mode'):
        assert e[field]==actual[field], (e['id'],field)
    assert all(nodes[x]['public_visibility']=='public' for x in (e['source'],e['target']))
    for passage in e['passages']:
        k=passage['post_id']
        proofs=[evidence[v] for v in parse(actual['evidence_ids'])]
        matches=[v for v in proofs if v['source_id']==post_sid(k) and v['url']==passage['url'] and v['locator']==passage['locator']]
        assert matches
        if k in observed or k in legacy:
            assert any(v['content_hash']==(observed.get(k) or legacy[k])['content_sha256'] for v in matches)
for r in intake['audit']['earlier']:
    if r['atlas_id']:
        assert set(r['after'])=={e['id'] for e in edges.values() if r['atlas_id'] in (e['source'],e['target']) and substantive(e)}
    if r['post_id'] in legacy:
        assert (r['status']=='needs reading')==bool(legacy[r['post_id']].get('pending'))
baseline=restore(copy.deepcopy(data))
assert fingerprint(baseline)==data[MARK]['baseline_sha256']
assert baseline['meta']['release']=='0.56'
for field in ('nodes','edges','evidence','profiles','sources'):
    assert set(r['node_id'] if field=='profiles' else r['id'] for r in baseline[field])<=set(r['node_id'] if field=='profiles' else r['id'] for r in data[field])
assert data['meta']['surprise_me_eligible_count']==data['meta']['public_entry_count']
print('0.57 full register, historical repair, evidence and reversal checks passed')

assert set(packet['delta_posts']) == {29902}
assert len(data['nodes']) == len(baseline['nodes']) + 1
assert len(data['edges']) == len(baseline['edges']) + 1
assert {29812,29814}.isdisjoint(posts)
assert {29812,29814}.isdisjoint(observed)
assert not any('publication_syscoi_post_'+str(k) in nodes or f'post-{k}' in reader for k in (29812,29814))
assert not any(eid.startswith(('e_syscoi_29812_', 'e_syscoi_29814_')) for eid in edges)
assert set(posts[29833]['edge_ids']) == {f'e_syscoi_29833_{kind}_52' for kind in ('vsm','recursion','feedback','boundary')}
assert {edges[eid]['target'] for eid in posts[29833]['edge_ids']} == {'method_or_methodology_viable_system_model_vsm','concept_organisational_recursion','concept_positive_feedback','concept_boundary'}

assert set(posts[29849]['edge_ids']) == {'e_syscoi_29849_self_organisation_53','e_syscoi_29849_comparison_53'}
assert 'e_syscoi_29849_comparison_53' in posts[29398]['edge_ids']
assert {edges[eid]['target'] for eid in posts[29849]['edge_ids']} == {'concept_self_organisation','publication_syscoi_post_29398'}

assert set(posts[29882]['edge_ids']) == {'e_syscoi_29882_networks_54'}
assert edges['e_syscoi_29882_networks_54']['target'] == 'concept_networks'

assert set(posts[29885]['edge_ids']) == {'e_syscoi_29885_leverage_55','e_syscoi_29885_csh_55'}
assert {edges[e]['target'] for e in posts[29885]['edge_ids']} == {'concept_leverage_points','method_or_methodology_critical_systems_heuristics_csh'}

assert set(posts[29888]['edge_ids']) == {'e_syscoi_29888_emergence_56'}
assert edges['e_syscoi_29888_emergence_56']['target'] == 'concept_emergence'
assert observed[29888]['content_sha256'] == '691930903492351fa964776214bfa782dcb25375df360ea1197acc6ef753a9dd'

assert set(posts[29902]['edge_ids']) == {'e_syscoi_29902_requisite_variety_57'}
assert edges['e_syscoi_29902_requisite_variety_57']['target'] == 'concept_requisite_variety'
assert observed[29902]['content_sha256'] == 'd94b865e068226f9b4a39caf6340820ed75d6ef5185972ae53c80cdd7c74505b'
