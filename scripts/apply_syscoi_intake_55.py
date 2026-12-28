#!/usr/bin/env python3
"""Reversible source and evidence recovery after the frozen 0.54 stage."""
import argparse, copy, hashlib, json, re, subprocess, sys
from collections import defaultdict
from html import escape
from apply_modelling_depth_46 import (ROOT, DOCS, ROWS, VALUES as BASE_VALUES, load, link, fingerprint,
    calculate_relational_depth, write_relational_document, graph_metrics, calculate, write,
    quality_result, readable, knowledge, page, replace_marked, history)
from apply_iteration_17 import enc, parse, edge_record, node_record
from apply_syscoi_relationships import MARK as OLD_MARK, PACKET as OLD_PACKET, render_connections, preserve_titles, substantive, post_sid
from build_syscoi_intake import projection, encoded, write_json, validate_manifest
from merge_syscoi_intake import merge

MANIFEST = ROOT / 'sources/syscoi/releases/0.55/intake.json'
PACKET = ROOT / 'sources/syscoi/releases/0.55/relationships.json'
MARK = 'syscoi_intake_55'
DATE = '2026-12-27'
RELEASE = '0.55'
VALUES = BASE_VALUES + ['syscoi_intake']

def restore(data):
    record = data.pop(MARK, None)
    if not record:
        return data
    for key, field in ROWS:
        originals = {r[field]: r for r in record['originals'][key]}
        added = set(record['added_ids'][key])
        data[key] = [copy.deepcopy(originals.get(r[field], r)) for r in data[key] if r[field] not in added]
    for key in VALUES:
        if key in record['original_values']:
            data[key] = copy.deepcopy(record['original_values'][key])
        else:
            data.pop(key, None)
    assert fingerprint(data) == record['baseline_sha256'], '0.55 reversal drift'
    return data

def apply_packet(data, catalogue, packet, manifest):
    data = restore(copy.deepcopy(data))
    baseline = copy.deepcopy(data)
    assert baseline['meta']['release'] == '0.54' and packet['release'] == RELEASE
    validate_manifest(manifest)
    historical = load(ROOT / 'sources/syscoi/releases/0.54/relationships.json')
    old_manifest = load(ROOT / 'sources/syscoi/releases/0.54/intake.json')
    current = {r['post_id']: r for r in manifest['posts']}
    before = {r['post_id']: r for r in old_manifest['posts']}
    assert all(current[k] == v for k,v in before.items()), 'Prior reviewed observations changed'
    delta = [r for r in manifest['posts'] if r['post_id'] not in before]
    assert {r['post_id'] for r in delta} == set(packet['delta_posts'])
    assert merge(old_manifest, delta) == manifest
    assert packet['legacy_review'] == historical['legacy_review'] and packet['cohort'] == historical['cohort']
    assert packet['posts'][:len(historical['posts'])] == historical['posts']
    assert packet['nodes'][:len(historical['nodes'])] == historical['nodes']
    assert packet['edges'][:len(historical['edges'])] == historical['edges']
    decisions = {r['post_id']: r for r in packet['posts']}
    assert len(decisions) == len(packet['posts']) and decisions.keys() == current.keys()
    assert all(decisions[k]['content_sha256'] == v['content_sha256'] for k,v in current.items())
    legacy = {r['post_id']: r for r in packet['legacy_review']}
    submanifest = dict(manifest, posts=delta)
    prior_intake = copy.deepcopy(data['syscoi_intake'])
    data, catalogue, addition = projection(submanifest, data, catalogue)
    intake = copy.deepcopy(prior_intake)
    assert not {r['id'] for r in intake['resources']} & {r['id'] for r in addition['resources']}
    intake['posts'] += addition['posts']
    intake['resources'] += addition['resources']
    intake['post_count'] = len(intake['posts'])
    intake['resource_count'] = len(intake['resources'])
    intake['reused_resource_count'] = sum(bool(r['existing_source_ids'] or r['existing_node_ids'] or r['existing_catalogue_ids']) for r in intake['resources'])
    intake['manifest_sha256'] = hashlib.sha256(encoded(manifest).encode()).hexdigest()
    intake['relationship_packet_sha256'] = fingerprint(packet)
    intake['graph_release'] = RELEASE
    intake['graph_edges_added'] = len(packet['edges'])
    intake['atlas_nodes_added'] = len(packet['nodes'])
    catalogue['counts'].update(continuous_syscoi_posts=intake['post_count'], continuous_syscoi_resources=intake['resource_count'])
    data['syscoi_intake'] = intake
    index = {key: {r[field]: r for r in data[key]} for key, field in ROWS}
    types = {r['relation_type']: r for r in data['relation_types']}
    def add(table, row):
        assert row['id'] not in index[table], row['id']
        data[table].append(row)
        index[table][row['id']] = row
    def public(i):
        return i in index['nodes'] and index['nodes'][i]['public_visibility'] == 'public' and data.get('canonical_redirects', {}).get(i,i) == i
    new_edges = packet['edges'][len(historical['edges']):]
    for item in packet['nodes'][len(historical['nodes']):]:
        ident=item['id']
        sids=sorted({post_sid(k) for k,d in decisions.items() if d.get('atlas_id')==ident})
        assert sids and set(sids)<=index['sources'].keys()
        seed=hashlib.sha256(ident.encode()).digest()
        x,y=[round(.14+.72*int.from_bytes(seed[b:b+3],'big')/16777216,6) for b in (0,3)]
        n=node_record(ident,item['label'],item['entity_type'],item['description'],sids,x,y,['syscoi'],level='described')
        n.update(status='candidate',review_status='research_pass_needs_editor',reviewed_by='',reviewed_at='',set_tags=enc(['systems','syscoi']),connection_pass=MARK,inclusion_reason=MARK)
        add('nodes',n)
    by_post=defaultdict(list)
    for e in new_edges:
        a,b=e['source'],e['target']
        assert public(a) and public(b) and a!=b
        typ=e['relation_type']
        family=types[typ]['relation_family']
        directed=str(types[typ]['directed']).lower()
        mode=e['assertion_mode']
        assert directed in ('true','false') and mode in ('asserted','interpreted')
        assert len(e['scope_conditions'].split())>=10 and e['plain_phrase'].strip()
        sids,evids,locators=[],[],[]
        for ref in e['passages']:
            k=ref['post_id']
            loc=ref['locator']
            sid=post_sid(k)
            ev='ev_'+e['id']+'_'+str(k)
            assert sid in index['sources'] and sid not in sids and loc.strip()
            assert k in current or k in legacy
            h=(current.get(k) or legacy[k])['content_sha256']
            assert re.fullmatch(r'[0-9a-f]{64}',h)
            assert re.match(r'https?://',ref['url'])
            add('evidence',dict(id=ev,source_id=sid,locator=loc,url=ref['url'],excerpt_or_summary=e['scope_conditions'],content_hash=h,evidence_type='located_public_reading',assertion_mode=mode,quality_tier='C',public_evidence_status='public',licence='Original paraphrase. Source terms apply.',review_status='research_pass_needs_editor',connection_pass=MARK))
            sids.append(sid);evids.append(ev);locators.append(str(k)+' · '+loc)
            by_post[k].append(e['id'])
        label='Editorial comparison' if mode=='interpreted' else 'Source attribution'
        row=edge_record(e['id'],a,b,typ,family,e['plain_phrase'],sids,' · '.join(locators),e['scope_conditions'],status='candidate',mode=mode,confidence='not quantified',review_label=label+', awaiting review')
        row.update(directed=directed,evidence_ids=enc(evids),connection_pass=MARK)
        assert substantive(row)
        add('edges',row)
    posts={r['post_id']:r for r in intake['posts']}
    for k in packet['delta_posts']:
        post=posts[k]
        i=decisions[k].get('atlas_id')
        ids=by_post[k]
        assert i and public(i) and any(i in (index['edges'][eid]['source'],index['edges'][eid]['target']) for eid in ids)
        post.update(atlas_id=i,edge_ids=ids,integration='connected',pending='',evidence_ids=['ev_'+eid+'_'+str(k) for eid in ids])
    for k, ids in by_post.items():
        if k in packet['delta_posts']:
            continue
        post = posts[k]
        assert post['atlas_id'] and all(post['atlas_id'] in (index['edges'][eid]['source'], index['edges'][eid]['target']) for eid in ids)
        post['edge_ids'] = list(dict.fromkeys(post['edge_ids'] + ids))
        post['evidence_ids'] = list(dict.fromkeys(post['evidence_ids'] + ['ev_'+eid+'_'+str(k) for eid in ids]))
    for resource in intake['resources']:
        resource['atlas_ids']=sorted({posts[k]['atlas_id'] for k in resource['post_ids'] if posts[k]['atlas_id']})
        resource['edge_ids']=sorted({eid for k in resource['post_ids'] for eid in posts[k]['edge_ids']})
    audit=intake['audit']
    audit['release']=RELEASE
    for row in audit['earlier']:
        k=row['post_id']
        if row['atlas_id']:
            row['after']=[e['id'] for e in data['edges'] if row['atlas_id'] in (e['source'],e['target']) and substantive(e)]
            if k in legacy and not legacy[k].get('pending'):
                assert row['after']
                row['status']='connected here'
                row['note']=legacy[k]['note']
            elif k in legacy:
                row['note']=legacy[k]['pending']
    audit['counts']={s:sum(r['status']==s for r in audit['earlier']) for s in audit['counts']}
    audit.update(intake_count=len(posts),connected=sum(bool(r['atlas_id']) for r in posts.values()),pending=[k for k,r in posts.items() if not r['atlas_id']],continuous_work_count=len({r['atlas_id'] for r in posts.values() if r['atlas_id']}),continuous_edge_count=len({e for r in posts.values() for e in r['edge_ids']}),recovered_legacy=[k for k,r in legacy.items() if not r.get('pending')],revised_or_new=packet['delta_posts'])
    data['relational_depth'] = calculate_relational_depth(data)
    data['relational_depth'].update(release=RELEASE, generated=DATE)
    data['graph_snapshot'] = calculate(data)
    metrics = graph_metrics(data)
    aggregate = data['relational_depth']['aggregate']
    public_ids = {n['id'] for n in data['nodes'] if n.get('public_visibility') == 'public'
                  and data.get('canonical_redirects', {}).get(n['id'], n['id']) == n['id']}
    data['meta'].update(
        release=RELEASE, generated=DATE, iteration_focus=packet['title'],
        release_digest_url='https://transduction.systems' + packet['release_route'],
        release_note='The SysCoI reading list links passages to atlas entries and distinguishes editorial comparisons from attributions.',
        node_count=len(data['nodes']), edge_count=len(data['edges']), source_count=len(data['sources']),
        evidence_count=len(data['evidence']), claim_count=len(data['claims']), journey_count=len(data['journeys']),
        profile_count=len({p['node_id'] for p in data['profiles']} & public_ids),
        public_entry_count=len(public_ids), surprise_me_eligible_count=len(public_ids),
        reader_connected_entry_count=aggregate['reader_connected_entries'],
        semantic_connected_entry_count=aggregate['semantic_connected_entries'],
        unconnected_entry_count=aggregate['connection_bands'].get('unconnected', 0),
        rich_entry_count=aggregate['connection_bands'].get('rich', 0),
        developing_entry_count=aggregate['connection_bands'].get('developing', 0),
        thin_entry_count=aggregate['connection_bands'].get('thin', 0),
        typed_edge_count=metrics['typed_edges'], substantive_edge_count=metrics['substantive_edges'],
        semantic_gap_entry_count=len(public_ids) - aggregate['semantic_connected_entries'],
        public_link_source_count=sum(s.get('public_link_status') == 'public_link' for s in data['sources']),
        no_public_link_source_count=sum(s.get('public_link_status') == 'no_public_link' for s in data['sources']))

    originals, added_ids = {}, {}
    for key,field in ROWS:
        old={r[field]:r for r in baseline[key]}
        new={r[field]:r for r in data[key]}
        assert set(old)<=set(new)
        originals[key]=[r for r in baseline[key] if r!=new[r[field]]]
        added_ids[key]=[r[field] for r in data[key] if r[field] not in old]
        if key in ('edges','nodes','evidence','profiles'):
            assert not originals[key], 'Previously reviewed graph records changed'
    data[MARK]=dict(originals=originals,added_ids=added_ids,original_values={k:baseline[k] for k in VALUES if k in baseline},baseline_sha256=fingerprint(baseline),source_packet='sources/syscoi/relationships.json',human_editorial_acceptance_changed=False)
    return data,catalogue

def release_outputs(data, packet):
    preserve_titles()
    intake = data['syscoi_intake']
    audit = intake['audit']
    destination = DOCS / 'library/syscoi'
    write_json(destination / 'intake.json', dict(intake, observed_posts=load(MANIFEST)['posts']))
    write_json(destination / 'audit.json', audit)
    (destination / 'index.html').write_text(render_connections(data, intake, manifest=load(MANIFEST)), encoding='utf-8')
    path = DOCS / 'library/catalogue.json'
    catalogue = load(path)
    posts = {p['post_id']: p for p in intake['posts']}
    for row in catalogue['records']:
        matches = [posts[k] for k in row.get('syscoi_post_ids', []) if k in posts]
        if not matches:
            continue
        work_ids = sorted({r['atlas_id'] for r in matches if r['atlas_id']})
        if len(work_ids) == 1 and not row.get('atlas_id'):
            row['atlas_id'] = work_ids[0]
        row['syscoi_edge_ids'] = sorted({i for r in matches for i in r['edge_ids']})
    path.write_text(json.dumps(catalogue, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    summary = ("Ken Carroll proposes working on the problems to which structures and rules were responses, using BUMPSPARRING and a reinterpretation of Meadows’ leverage points. Patrick Hoverstadt introduces the prospective 42 systems-principles initiative. SCiO Belgium proposes using critical systems heuristics with participants’ own cases to question boundaries, relevant knowledge, affected parties and influence. The abstracts describe proposed practice, not evaluated outcomes.")
    edition = dict(reader_release=RELEASE, graph_release=RELEASE, date=DATE, title=packet['title'],
                   reading_url=packet['route'], release_url=packet['release_route'], summary=summary)
    write_json(DOCS / 'reader-edition.json', edition)
    update = DOCS / packet['release_route'].strip('/')
    update.mkdir(parents=True, exist_ok=True)
    body = '<p>Release 0.55 · 27 December 2026</p><p>' + escape(summary) + '</p>'
    body += '<p>' + link(packet['route'], 'Read the whole collection') + '</p>'
    body += '<h2>New and revised readings</h2>'
    for k in packet['delta_posts']:
        r = posts[k]
        body += '<p>' + link('/library/syscoi/#post-' + str(k), next(x['title'] for x in load(MANIFEST)['posts'] if x['post_id'] == k)) + '</p>'
    body += '<h2>Earlier reading audit retained</h2>'
    for r in packet['legacy_review']:
        body += '<p>' + link(r['url'], str(r['post_id'])) + ' · ' + escape(r.get('note', r.get('pending', ''))) 
        if not r.get('pending'):
            body += ' · ' + link('/#view=item&id=' + r['atlas_id'], 'Atlas entry')
        body += '</p>'
    body += '<p>' + link('/library/syscoi/audit.json', 'Full reading audit') + ' · ' + link('/updates/2026-12-26-syscoi-economic-complexity/', 'Previous edition 0.54') + '</p>'
    html = page(packet['title'], summary, packet['release_route'], body, RELEASE)
    (update / 'index.html').write_text(html.replace('</head>', '<style>main{overflow-wrap:anywhere}</style></head>'), encoding='utf-8')
    replace_marked(DOCS / 'updates/index.html', '<section><h2>' + link(packet['release_route'], 'Release 0.55 · ' + packet['title']) + '</h2><p>' + escape(summary) + '</p></section>', '<main>\n', marker=MARK)
    home = DOCS / 'index.html'
    card = '<section class="resource-pathways" id="syscoiConnections"><h2>' + link(packet['release_route'], packet['title']) + '</h2><p>What did the sources actually say? ' + link(packet['route'], 'New reading from SysCoI') + '</p></section>'
    replace_marked(home, card, '<!-- readable-atlas-20261105 -->', before=True, marker=OLD_MARK)
    text = home.read_text(encoding='utf-8')
    text = re.sub(r'<a id="releaseBadge"[^>]*>Release [^<]+</a>', '<a id="releaseBadge" data-reader-release="0.55" href="/versions/" aria-label="Version history, current release 0.55">Release 0.55</a>', text, count=1)
    text = re.sub(r'assets/public-data.js\?v=[^"\s]+', 'assets/public-data.js?v=0.55-syscoi-20261227', text)
    text = re.sub(r'assets/app.js\?v=[^"\s]+', 'assets/app.js?v=0.55-syscoi', text)
    text = re.sub(r'assets/reader-punctuation.js\?v=[^"\s]+', 'assets/reader-punctuation.js?v=0.55-titles', text)
    aggregate = data['relational_depth']['aggregate']
    measures = [(data['meta']['public_entry_count'], 'readable public entries'), (aggregate['reader_connected_entries'], 'with reader connections'),
                (aggregate['connection_bands'].get('rich', 0) + aggregate['connection_bands'].get('developing', 0), 'developing or rich'), (aggregate['reader_statements'], 'reader relationship statements')]
    pattern = r'<div class="metrics" id="homeMetrics"[^>]*>(?:\s*<div class="metric">.*?</div>){4}\s*</div>'
    assert re.search(pattern, text, re.S), 'Homepage metric contract changed'
    cells = ''.join('<div class="metric"><strong>' + str(n) + '</strong><span>' + label + '</span></div>' for n, label in measures)
    home.write_text(re.sub(pattern, '<div class="metrics" id="homeMetrics" aria-label="Atlas counts">' + cells + '</div>', text, count=1, flags=re.S), encoding='utf-8')
    changelog = ROOT / 'CHANGELOG.md'
    text = changelog.read_text(encoding='utf-8')
    if not re.search(r'^## 0\.55 [–—] ', text, re.M):
        text = text.replace('# Changelog\n', '# Changelog\n\n## 0.55 – 27 December 2026\n\n' + summary + '\n', 1)
    changelog.write_text(text, encoding='utf-8')
    citation = ROOT / 'CITATION.cff'
    text = re.sub(r'^version:.*$', "version: '0.55'", citation.read_text(encoding='utf-8'), flags=re.M)
    citation.write_text(re.sub(r'^date-released:.*$', "date-released: '2026-12-27'", text, flags=re.M), encoding='utf-8')
    sitemap = DOCS / 'sitemap.xml'
    text = sitemap.read_text(encoding='utf-8')
    for route in [packet['release_route']]:
        if 'https://transduction.systems' + route not in text:
            text = text.replace('</urlset>', '<url><loc>https://transduction.systems' + route + '</loc><lastmod>' + DATE + '</lastmod></url></urlset>')
    sitemap.write_text(text, encoding='utf-8')
    history(ROOT, RELEASE)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reverse',action='store_true')
    args=parser.parse_args()
    data=load(ROOT/'data/public-data.json')
    if args.reverse:
        if MARK in data:
            write(restore(data))
        replace_marked(DOCS/'updates/index.html',marker=MARK)
        route=load(PACKET)['release_route']
        (DOCS/route.strip('/')/'index.html').unlink(missing_ok=True)
        sitemap=DOCS/'sitemap.xml'
        if sitemap.exists():
            text=sitemap.read_text(encoding='utf-8')
            sitemap.write_text(re.sub(r'<url>\s*<loc>'+re.escape('https://transduction.systems'+route)+r'</loc>.*?</url>','',text,flags=re.S),encoding='utf-8')
        return
    packet=load(PACKET)
    catalogue_path=DOCS/'library/catalogue.json'
    data,catalogue=apply_packet(data,load(catalogue_path),packet,load(MANIFEST))
    catalogue_path.write_text(encoded(catalogue)+'\n',encoding='utf-8')
    write(data)
    subprocess.run([sys.executable,str(ROOT/'scripts/reconcile_feedback_observations.py'),'--as-of',DATE],check=True)
    data=load(ROOT/'data/public-data.json')
    quality=quality_result(data)
    quality.update(release=RELEASE,generated=DATE)
    for key in ['adversarial_review','doncaster_lineage_review']:
        quality[key]=data[key]
    for filename in ['data/relationship-quality.json','docs/assets/relationship-quality.json']:
        (ROOT/filename).write_text(json.dumps(quality,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    write_relational_document(data)
    readable()
    knowledge()
    subprocess.run([sys.executable,str(ROOT/'scripts/build_dependency_reader.py')],check=True)
    subprocess.run([sys.executable,str(ROOT/'scripts/build_adventure_42.py'),'--atlas-only'],check=True)
    subprocess.run([sys.executable,str(ROOT/'scripts/build_change_readings.py')],check=True)
    release_outputs(data,packet)
    print('0.55: source and evidence recovery applied')
if __name__=='__main__':
    main()
