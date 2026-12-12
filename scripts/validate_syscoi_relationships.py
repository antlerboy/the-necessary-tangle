#!/usr/bin/env python3
"""Require visible, evidenced relationships for all connected leads, including revisions."""
import copy
from apply_syscoi_relationships import (ROOT, DOCS, MARK, PACKET, RELEASE, apply_packet,
                                        load, fingerprint, parse, post_sid, restore, substantive)

data = load(DOCS / 'assets/public-data.json')
packet = load(PACKET)
intake = load(DOCS / 'library/syscoi/intake.json')
audit = load(DOCS / 'library/syscoi/audit.json')
reader = (DOCS / 'library/syscoi/index.html').read_text(encoding='utf-8')
assert data['meta']['release'] == RELEASE == intake['graph_release']
assert intake.pop('observed_posts') == load(PACKET.with_name('intake.json'))['posts']
assert data['syscoi_intake'] == intake and audit == intake['audit']
assert intake['relationship_packet_sha256'] == fingerprint(packet)
assert load(DOCS / 'reader-edition.json')['graph_release'] == RELEASE
assert 'Release ' + RELEASE in (DOCS / 'index.html').read_text(encoding='utf-8')
assert len(audit['earlier']) == 64 == sum(audit['counts'].values())
assert len(audit['cohort']) == 22 and all(audit['cohort'].values())
assert audit['connected'] + len(audit['pending']) == intake['post_count']
edges = {e['id']: e for e in data['edges']}
evidence = {v['id']: v for v in data['evidence']}
posts = {p['post_id']: p for p in intake['posts']}
assert len(edges) == len(data['edges']) and len(evidence) == len(data['evidence'])
assert set(data[MARK]['added_ids']['edges']) == {e['id'] for e in packet['edges']}
assert set(data[MARK]['added_ids']['nodes']) == {n['id'] for n in packet['nodes']}
for p in posts.values():
    k = p['post_id']
    section = reader.split(f'id="connections-{k}"', 1)[1].split('</section>', 1)[0]
    if p['integration'] == 'pending':
        assert not p['atlas_id'] and not p['edge_ids'] and p['pending'] and k in audit['pending']
        assert 'Further reading needed' in section
        continue
    assert p['atlas_id'] and p['edge_ids'] and p['evidence_ids']
    assert '/#view=item&amp;id=' + p['atlas_id'] + '"' in section
    assert any(substantive(edges[e]) and p['atlas_id'] in [edges[e]['source'], edges[e]['target']] for e in p['edge_ids'])
    for eid in p['edge_ids']:
        edge = edges[eid]
        assert f'data-edge="{eid}"' in section and post_sid(k) in parse(edge['source_ids'])
        assert any(evidence[v]['source_id'] == post_sid(k) and evidence[v]['content_hash'] == p['content_sha256']
                   for v in parse(edge['evidence_ids']))
for eid in data[MARK]['added_ids']['edges']:
    e = edges[eid]
    assert e['claim_status'] == 'candidate' and not e['reviewed_by'] and not e['reviewed_at']
    assert e['assertion_mode'] in ('interpreted', 'asserted')
    assert e['source_locator'] and e['scope_conditions'] and e['source'] != e['target']
    assert [evidence[v]['source_id'] for v in parse(e['evidence_ids'])] == parse(e['source_ids'])
    assert all(evidence[v]['locator'] and evidence[v]['url'] for v in parse(e['evidence_ids']))
for row in audit['earlier']:
    if row['atlas_id']:
        assert set(row['before']) <= set(row['after'])
        assert set(row['after']) == {e['id'] for e in edges.values() if substantive(e)
                                     and row['atlas_id'] in (e['source'], e['target'])}
baseline = restore(copy.deepcopy(data))
assert fingerprint(baseline) == data[MARK]['baseline_sha256']
rebuilt = apply_packet(data, packet)
for field in ('nodes', 'edges', 'profiles', 'evidence', 'sources', 'syscoi_intake'):
    assert rebuilt[field] == data[field], 'Rebuild drift in ' + field
for mutate in ('missing', 'revised', 'orphan'):
    bad = copy.deepcopy(packet)
    if mutate == 'missing':
        bad['posts'].pop()
    if mutate == 'revised':
        bad['posts'][0]['content_sha256'] = '0' * 64
    if mutate == 'orphan':
        bad['edges'] = [e for e in bad['edges'] if not any(x['post_id'] == bad['cohort'][0] for x in e['passages'])]
    try:
        apply_packet(data, bad)
    except AssertionError:
        pass
    else:
        raise AssertionError('Incorrectly accepted ' + mutate)
print('SysCoI graph and reading routes verified', audit['counts'], audit['cohort_edge_count'])
