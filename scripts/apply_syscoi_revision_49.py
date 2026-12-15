#!/usr/bin/env python3
"""Reversible source revision after the frozen 0.48 stage."""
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

MANIFEST = ROOT / 'sources/syscoi/releases/0.49/intake.json'
PACKET = ROOT / 'sources/syscoi/releases/0.49/relationships.json'
MARK = 'syscoi_revision_49'
DATE = '2026-12-13'
RELEASE = '0.49'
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
    assert fingerprint(data) == record['baseline_sha256'], '0.49 reversal drift'
    return data

def apply_packet(data, catalogue, packet, manifest):
    data = restore(copy.deepcopy(data))
    baseline = copy.deepcopy(data)
    assert baseline['meta']['release'] == '0.48' and packet['release'] == RELEASE
    validate_manifest(manifest)
    historical = load(ROOT / 'sources/syscoi/releases/0.48/relationships.json')
    old_manifest = load(ROOT / 'sources/syscoi/releases/0.48/intake.json')
    current = {r['post_id']: r for r in manifest['posts']}
    before = {r['post_id']: r for r in old_manifest['posts']}
    assert current.keys() == before.keys()
    delta = [r for k,r in current.items() if r != before[k]]
    assert [r['post_id'] for r in delta] == packet['delta_posts'] == [29797]
    assert merge(old_manifest, delta) == manifest
    assert packet['nodes'] == historical['nodes'] and packet['edges'] == historical['edges']
    assert packet['legacy_review'] == historical['legacy_review'] and packet['cohort'] == historical['cohort']
    decisions = {r['post_id']: r for r in packet['posts']}
    assert decisions.keys() == current.keys()
    assert all(decisions[k]['content_sha256'] == v['content_sha256'] for k,v in current.items())
    for r in historical['posts']:
        expected = dict(r, content_sha256=current[r['post_id']]['content_sha256'])
        assert decisions[r['post_id']] == expected
    revised = delta[0]
    k = revised['post_id']
    previous = before[k]
    assert revised['description'] == previous['description']
    assert revised['description_sources'][0]['locator'] == previous['description_sources'][0]['locator']
    sid = post_sid(k)
    source = next(r for r in data['sources'] if r['id'] == sid)
    assert source['content_hash'] == previous['content_sha256']
    source.update(content_hash=revised['content_sha256'], wp_modified_local=revised['modified_local'],
                  original_urls=encoded(revised['original_urls']), description_sources=revised['description_sources'],
                  versions=revised['versions'], last_checked=DATE)
    intake = data['syscoi_intake']
    post = next(r for r in intake['posts'] if r['post_id'] == k)
    assert post['atlas_id'] == decisions[k]['atlas_id']
    assert post['edge_ids'] == ['e_syscoi_29797_inhibition_48']
    assert post['evidence_ids'] == ['ev_e_syscoi_29797_inhibition_48_29797']
    for ev in data['evidence']:
        if ev['id'] in post['evidence_ids']:
            assert ev['source_id'] == sid and ev['content_hash'] == previous['content_sha256']
            ev['content_hash'] = revised['content_sha256']
    post.update(content_sha256=revised['content_sha256'], modified_local=revised['modified_local'])
    resource = next(r for r in intake['resources'] if r['id'] == post['resource_id'])
    assert resource['post_ids'] == [k]
    resource['description_sources'] = revised['description_sources']
    intake.update(manifest_sha256=hashlib.sha256(encoded(manifest).encode()).hexdigest(),
                  relationship_packet_sha256=fingerprint(packet), graph_release=RELEASE)
    intake['audit'].update(release=RELEASE, revised_or_new=[k])
    data['meta'].update(release=RELEASE, generated=DATE, iteration_focus=packet['title'],
                        release_digest_url='https://transduction.systems' + packet['release_route'],
                        release_note='Source revision checked against the existing located connection; no new work or relationship.')
    data['relational_depth'] = calculate_relational_depth(data)
    data['relational_depth'].update(release=RELEASE, generated=DATE)
    data['graph_snapshot'] = calculate(data)
    originals, added_ids = {}, {}
    for key,field in ROWS:
        old={r[field]:r for r in baseline[key]}
        new={r[field]:r for r in data[key]}
        assert old.keys() == new.keys()
        originals[key]=[r for r in baseline[key] if r!=new[r[field]]]
        added_ids[key]=[]
        if key not in ('sources','evidence'):
            assert not originals[key]
    assert [r['id'] for r in originals['sources']] == [sid]
    assert [r['id'] for r in originals['evidence']] == post['evidence_ids']
    data[MARK]=dict(originals=originals,added_ids=added_ids,original_values={key:baseline[key] for key in VALUES if key in baseline},baseline_sha256=fingerprint(baseline),source_packet='sources/syscoi/relationships.json',human_editorial_acceptance_changed=False)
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
    summary = ('The WordPress source for Freud’s Selection 6.4 changed. Its existing passage still supports the same scoped connection. The earlier observation is retained; no duplicate work or edge is added.')
    edition = dict(reader_release=RELEASE, graph_release=RELEASE, date=DATE, title=packet['title'],
                   reading_url=packet['route'], release_url=packet['release_route'], summary=summary)
    write_json(DOCS / 'reader-edition.json', edition)
    update = DOCS / packet['release_route'].strip('/')
    update.mkdir(parents=True, exist_ok=True)
    body = '<p>Release 0.49 · 13 December 2026</p><p>' + escape(summary) + '</p>'
    body += '<p>' + link(packet['route'], 'Read the whole collection') + '</p>'
    body += '<h2>New and revised readings</h2>'
    for k in packet['delta_posts']:
        r = posts[k]
        body += '<p>' + link('/library/syscoi/#post-' + str(k), next(x['title'] for x in load(MANIFEST)['posts'] if x['post_id'] == k)) + '</p>'
    body += '<p>' + link('/library/syscoi/audit.json', 'Full reading audit') + ' · ' + link('/updates/2026-12-12-syscoi-recovery/', 'Previous edition 0.48') + '</p>'
    html = page(packet['title'], summary, packet['release_route'], body, RELEASE)
    (update / 'index.html').write_text(html.replace('</head>', '<style>main{overflow-wrap:anywhere}</style></head>'), encoding='utf-8')
    replace_marked(DOCS / 'updates/index.html', '<section><h2>' + link(packet['release_route'], 'Release 0.49 · ' + packet['title']) + '</h2><p>' + escape(summary) + '</p></section>', '<main>\n', marker=MARK)
    home = DOCS / 'index.html'
    card = '<section class="resource-pathways" id="syscoiConnections"><h2>' + link(packet['release_route'], packet['title']) + '</h2><p>What did the sources actually say? ' + link(packet['route'], 'New reading from SysCoI') + '</p></section>'
    replace_marked(home, card, '<!-- readable-atlas-20261105 -->', before=True, marker=OLD_MARK)
    text = home.read_text(encoding='utf-8')
    text = re.sub(r'<a id="releaseBadge"[^>]*>Release [^<]+</a>', '<a id="releaseBadge" data-reader-release="0.49" href="/versions/" aria-label="Version history, current release 0.49">Release 0.49</a>', text, count=1)
    text = re.sub(r'assets/public-data.js\?v=[^"\s]+', 'assets/public-data.js?v=0.49-syscoi-20261213', text)
    text = re.sub(r'assets/app.js\?v=[^"\s]+', 'assets/app.js?v=0.49-syscoi', text)
    text = re.sub(r'assets/reader-punctuation.js\?v=[^"\s]+', 'assets/reader-punctuation.js?v=0.49-titles', text)
    aggregate = data['relational_depth']['aggregate']
    measures = [(data['meta']['public_entry_count'], 'readable public entries'), (aggregate['reader_connected_entries'], 'with reader connections'),
                (aggregate['connection_bands'].get('rich', 0) + aggregate['connection_bands'].get('developing', 0), 'developing or rich'), (aggregate['reader_statements'], 'reader relationship statements')]
    pattern = r'<div class="metrics" id="homeMetrics"[^>]*>(?:\s*<div class="metric">.*?</div>){4}\s*</div>'
    assert re.search(pattern, text, re.S), 'Homepage metric contract changed'
    cells = ''.join('<div class="metric"><strong>' + str(n) + '</strong><span>' + label + '</span></div>' for n, label in measures)
    home.write_text(re.sub(pattern, '<div class="metrics" id="homeMetrics" aria-label="Atlas counts">' + cells + '</div>', text, count=1, flags=re.S), encoding='utf-8')
    changelog = ROOT / 'CHANGELOG.md'
    text = changelog.read_text(encoding='utf-8')
    if not re.search(r'^## 0\.49 [–—] ', text, re.M):
        text = text.replace('# Changelog\n', '# Changelog\n\n## 0.49 – 13 December 2026\n\n' + summary + '\n', 1)
    changelog.write_text(text, encoding='utf-8')
    citation = ROOT / 'CITATION.cff'
    text = re.sub(r'^version:.*$', "version: '0.49'", citation.read_text(encoding='utf-8'), flags=re.M)
    citation.write_text(re.sub(r'^date-released:.*$', "date-released: '2026-12-13'", text, flags=re.M), encoding='utf-8')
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
    print('0.49: source revision applied')
if __name__=='__main__':
    main()
