#!/usr/bin/env python3
"""Build a bounded, source-labelled change-making reader without changing the graph."""
import argparse
import json
import re
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

from build_readable_atlas import page

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
SOURCE = ROOT / 'sources/change-readings'
ROUTE = '/reading/whose-change-whose-evidence/'
REGISTER = '/library/art-of-change-making/'
MARK = 'change-readings-20261201'
READER_CSS = '''
.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%}
th,td{text-align:left;vertical-align:top;padding:.65rem;border-bottom:1px solid #b9aca0}
.change-reading{scroll-margin-top:1rem}.source-detail{margin:1rem 0}
.source-detail summary{cursor:pointer;padding:.65rem 0;min-height:44px}
main nav a{display:inline-block;padding:.45rem 0}p,a{overflow-wrap:anywhere}
.mobile-label{display:none}
@media(max-width:640px){
  .table-wrap{overflow:visible}table,tbody{display:block}
  caption{display:block;text-align:left}
  thead{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
  tbody tr{display:block;border:1px solid #b9aca0;margin:.8rem 0;padding:.75rem}
  tbody th,tbody td{display:block;border:0;padding:.35rem 0;min-width:0}
  tbody th{font-size:1.12rem}.mobile-label{display:inline;font-weight:bold}
}
'''


def link(url, label):
    return '<a href="' + escape(url, quote=True) + '">' + escape(label) + '</a>'


def para(text):
    return '<p>' + escape(text) + '</p>'


def marked(text, body, anchor):
    pattern = r'<!-- ' + MARK + r' -->.*?<!-- /' + MARK + r' -->'
    existing = list(re.finditer(pattern, text, flags=re.S))
    assert len(existing) <= 1, 'Duplicate owned insertion block: ' + MARK
    if existing:
        match = existing[0]
        return text[:match.start()] + '<!-- ' + MARK + ' -->' + body + '<!-- /' + MARK + ' -->' + text[match.end():]
    text = re.sub(r'\n?<!-- ' + MARK + r' -->.*?<!-- /' + MARK + r' -->\n?', '', text, flags=re.S)
    block = '\n<!-- ' + MARK + ' -->' + body + '<!-- /' + MARK + ' -->\n'
    if re.fullmatch(r'#[A-Za-z][\w:.-]*', anchor):
        match = re.search(r'<h2\b[^>]*\bid="' + re.escape(anchor[1:]) + r'"[^>]*>.*?</h2>', text, flags=re.S)
        assert match, 'Missing heading identity: ' + anchor
        return text[:match.end()] + block + text[match.end():]
    assert anchor in text, 'Missing insertion anchor: ' + anchor
    return text.replace(anchor, anchor + block, 1)


def write(route, title, description, body, release):
    folder = DOCS / route.strip('/')
    folder.mkdir(parents=True, exist_ok=True)
    html = page(title, description, route, body, release)
    html = html.replace('</head>', '<style>' + READER_CSS + '</style></head>')
    html = html.replace('Graph research edition ' + release, 'Reading guide 1.0 · 1 December 2026 · Graph research edition ' + release)
    (folder / 'index.html').write_text(html, encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reverse', action='store_true')
    args = parser.parse_args()
    anchors = [('index.html', '#practicalRoutesTitle'), ('library/index.html', '</header>'), ('journeys/index.html', '</h1>'), ('updates/index.html', '</h1>'), ('versions/index.html', '</h1>')]
    if args.reverse:
        for filename, _ in anchors:
            file = DOCS / filename
            if file.exists():
                file.write_text(re.sub(r'\n?<!-- ' + MARK + r' -->.*?<!-- /' + MARK + r' -->\n?', '', file.read_text(encoding='utf-8'), flags=re.S), encoding='utf-8')
        if (ROOT / 'sources/change-readings-stage2/evidence-packet.json').is_file():
            from build_change_readings_stage2 import reverse as reverse_supplement
            reverse_supplement()
        return
    packet = json.loads((SOURCE / 'evidence-packet.json').read_text(encoding='utf-8'))
    inventory = json.loads((SOURCE / 'article-inventory.json').read_text(encoding='utf-8'))
    availability = json.loads((SOURCE / 'availability.json').read_text(encoding='utf-8'))
    reachable = {row['url'] for row in availability['results'] if row.get('status') == 200}
    data = json.loads((DOCS / 'assets/public-data.json').read_text(encoding='utf-8'))
    release = data['meta']['release']
    records = {row['id']: row for row in packet['records']}
    assert len(records) == 6 and len(inventory['items']) == 73
    assert len({row['url'] for row in inventory['items']}) == 73
    assert set(records) == set(packet['journey']['steps'])
    nodes = {row['id']: row for row in data['nodes']}
    profiles = {row['node_id'] for row in data['profiles']}
    body = para('A proposal can solve a queue and still fail the people who need the service. These six readings ask different questions about a change: what kind of problem is it, whose need counts, who authorises action, whom the work serves, what brings people into it, and what can be learnt afterwards.')
    body += '<aside class="status"><h2>What this guide claims</h2>' + para('Six Leadership Centre articles have been read and compared with separate primary references. Four primary references were only partly accessible; each reading records what was inspected. The sequence and exercises are original editorial comparisons. They do not establish historical influence, necessary dependencies, or an evaluated intervention method. Curator review remains open.') + '</aside>'
    body += '<nav aria-label="Reading questions"><ol>'
    questions = ['How should we frame the problem?', 'Whose need is being counted?', 'What would justify the change?', 'Whom are we helping?', 'Who recognises the invitation?', 'What happened, and whose account survives?']
    for ident, question in zip(packet['journey']['steps'], questions):
        body += '<li>' + link('#' + ident, question) + '</li>'
    body += '</ol></nav><section id="case"><h2>A case to work through</h2>' + para(packet['scenario']) + '</section>'
    body += '<section id="choose"><h2>Choose a reading for the decision</h2><div class="table-wrap"><table role="table"><caption>Different questions and limits</caption><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Your question</th><th scope="col" role="columnheader">Start with</th><th scope="col" role="columnheader">What it does not settle</th></tr></thead><tbody role="rowgroup">'
    limits = ['Who has legitimate authority', 'Which response deserves funding', 'Whether the claimed benefit occurs', 'Whether all interests can be reconciled', 'Whether the proposed action works', 'What caused the measured outcome']
    for ident, question, limit in zip(packet['journey']['steps'], questions, limits):
        row = records[ident]
        body += '<tr role="row"><th scope="row" role="rowheader">' + escape(question) + '</th><td role="cell"><span class="mobile-label" aria-hidden="true">Read: </span>' + link('#' + ident, row['title']) + '</td><td role="cell"><span class="mobile-label" aria-hidden="true">Does not settle: </span>' + escape(limit) + '</td></tr>'
    body += '</tbody></table></div></section>'
    for index, ident in enumerate(packet['journey']['steps']):
        row = records[ident]
        body += '<article id="' + ident + '" class="change-reading"><h2>' + escape(questions[index]) + '</h2><h3>' + escape(row['title']) + '</h3>'
        body += para(row['author']) + '<h4>Source account</h4>' + para(row['claim']) + '<h4>Try it on the case</h4>' + para(row['interpretation']) + para(row['task']) + '<h4>Limits</h4>' + para(row['limit']) + para(row['connection'])
        for key, label in [('core', 'Leadership Centre article'), ('primary', 'Separate primary reference')]:
            source = row[key]
            body += '<details class="source-detail"><summary>' + label + ': source and reading limits</summary>' + para(source['title']) + '<p>' + link(source['url'], 'Open the original source') + '</p>'
            body += para('Publication date: ' + str(source.get('date') or 'not established') + '.') + para('Locator: ' + source['locator']) + para('Inspection: ' + source['access'])
            if source.get('rights'):
                body += para('Reuse: ' + source['rights'])
            body += '</details>'
        atlas_ids = row.get('atlas_ids', [])
        if atlas_ids:
            body += '<p>Compare with other atlas questions (editorial links): '
            links = []
            for node_id in atlas_ids:
                assert node_id in nodes, 'Unknown atlas identity: ' + node_id
                target = '/entries/' + node_id + '/' if node_id in profiles else '/#view=item&id=' + node_id
                links.append(link(target, nodes[node_id]['label']))
            body += ' · '.join(links) + '</p>'
        nxt = packet['journey']['steps'][index + 1] if index + 1 < len(records) else 'compare'
        body += '<p>' + link('#' + nxt, 'Next question' if nxt != 'compare' else 'Compare your answers') + ' · ' + link('#choose', 'Choose another reading') + '</p></article>'
    body += '<section id="compare"><h2>Compare your answers</h2>' + para('Put Bradshaw’s account of need beside Moore and Khagram’s account of public value. A need can remain unexpressed; a proposal still needs legitimacy and the capacity to deliver. Which evidence would you lose if you used only demand figures?')
    body += para('Then compare Ganz’s public narrative with a learning history. A truthful invitation can mobilise action. A later inquiry must leave room for people who refused the invitation or experienced its consequences differently. What would you preserve in the record that you would not put in a campaign speech?') + '</section>'
    body += '<section><h2>Sources, coverage, and corrections</h2><p>' + link(REGISTER, 'Inspect all 73 article destinations and the review queue') + ' · ' + link('/library/?collection=Art%20of%20Change%20Making', 'Search this source collection') + ' · ' + link('/#view=contribute', 'Suggest a correction with its source') + '</p><p><a href="' + ROUTE + 'portable-guide.html" download="Whose change whose evidence guide 1.0.html">Download the guide for offline reading</a>. The notes and exercises work offline; linked original sources and atlas entries need a connection.</p>' + para(inventory['rights']) + '</section>'
    write(ROUTE, packet['journey']['title'], packet['journey']['question'], body, release)
    guide_folder = DOCS / ROUTE.strip('/')
    portable = (guide_folder / 'index.html').read_text(encoding='utf-8')
    css = (DOCS / 'assets/readable-atlas.css').read_text(encoding='utf-8')
    portable = portable.replace('<link rel="stylesheet" href="/assets/readable-atlas.css">', '<style>' + css + '</style>')
    portable = portable.replace('<link rel="icon" href="/favicon.svg">', '')
    portable = portable.replace('</head>', '<meta name="tangle-export" content="offline"></head>', 1)
    portable = re.sub(r'href="(/[^"\s]*)"', lambda match: 'href="https://transduction.systems' + match[1] + '"', portable)
    (guide_folder / 'portable-guide.html').write_text(portable, encoding='utf-8')

    developed = {row['core']['url']: row for row in records.values()}
    body = para('The Leadership Centre’s article library links to 73 distinct destinations. Six have developed reading notes here, each with a separate primary reference. The remaining 67 are a review queue. Three destinations failed during the initial source pass; a later independent availability check reached all 73. Retrieval does not establish substantive reading.')
    body += '<p>' + link(ROUTE, 'Read Whose change, whose evidence?') + ' · ' + link(inventory['source'], 'Visit the original article library') + '</p><p>' + link(REGISTER + 'evidence.json', 'Download the six-reading evidence record (JSON)') + ' · ' + link(REGISTER + 'inventory.json', 'Download the complete destination inventory (JSON)') + ' · ' + link(REGISTER + 'availability.json', 'Inspect the dated source-link check (JSON)') + '</p>'
    body += '<aside class="status"><h2>Reading and reuse limits</h2>' + para(inventory['catalogue_warning']) + para(inventory['publication_dates']) + para(inventory['rights']) + '</aside>'
    body += '<ul class="connections">'
    incoming = []
    for item in inventory['items']:
        selected = developed.get(item['url'])
        status = 'Developed reading; separate primary reference and access limits recorded.' if selected else ('Destination resolved; independent reference and substantive review pending.' if item['fetch_status'] == 'fetched' else 'Initial access failed: ' + item['fetch_status'] + '; substantive review pending.')
        if item['url'] in reachable:
            status += ' Later availability check: HTTP 200.'
        body += '<li><h2>' + link(item['url'], item['title']) + '</h2>' + para(status)
        if selected:
            body += '<p>' + link(ROUTE + '#' + selected['id'], 'Read the account, practical question, and sources') + '</p>'
        body += '</li>'
        slug = urlsplit(item['url']).path.rstrip('/').split('/')[-1]
        # The institution publishes the core page. Thinkers discussed by that
        # page and authors of a separate primary work are not its byline.
        incoming.append({'id': 'resource_aocm_' + slug.replace('-', '_'), 'title': item['title'], 'url': item['url'], 'authors': ['Leadership Centre'], 'collection': 'Art of Change Making', 'format': 'Article', 'year': '', 'summary': selected['claim'] if selected else 'Article destination inventory only. No substantive account or independent reference checked for this record.', 'review': status + ' Core-page publisher recorded; no individual byline established. Developed account also uses the separate primary reference linked in the guide.' if selected else status + ' Core-page publisher recorded; no individual byline established.', 'locator': selected['core']['locator'] if selected else 'Article-library link; not claim-level evidence.', 'reading_url': ROUTE + '#' + selected['id'] if selected else REGISTER, 'connections': [], 'atlas_id': (selected.get('atlas_ids') or [''])[0] if selected else ''})
    body += '</ul><section><h2>Deferred or rejected uses</h2><ul>'
    for row in packet['rejected_or_deferred']:
        body += '<li>' + escape(row['item'] + ': ' + row['reason']) + '</li>'
    body += '</ul></section>'
    write(REGISTER, 'The Art of Change Making: reading and review register', '73 article destinations, six developed readings, primary references, and explicit access and reuse limits.', body, release)
    for source, output in [('evidence-packet.json', 'evidence.json'), ('article-inventory.json', 'inventory.json'), ('availability.json', 'availability.json')]:
        (DOCS / REGISTER.strip('/') / output).write_bytes((SOURCE / source).read_bytes())

    catalogue_path = DOCS / 'library/catalogue.json'
    catalogue = json.loads(catalogue_path.read_text(encoding='utf-8'))
    for record in incoming:
        matches = [i for i, old in enumerate(catalogue['records']) if old['id'] == record['id'] or old['url'].rstrip('/') == record['url'].rstrip('/')]
        assert len(matches) <= 1, 'Ambiguous source identity: ' + record['url']
        if matches:
            old = catalogue['records'][matches[0]]
            record.update(id=old['id'], connections=old.get('connections', []), atlas_id=old.get('atlas_id') or record['atlas_id'])
            catalogue['records'][matches[0]] = {**old, **record}
        else:
            catalogue['records'].append(record)
    catalogue['counts']['source_register_records'] = len(catalogue['records'])
    catalogue['counts']['art_of_change_making_records'] = len(incoming)
    catalogue_path.write_text(json.dumps(catalogue, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    teasers = [
        '<article><h3>' + link(ROUTE, 'Whose change, whose evidence?') + '</h3><p>Six readings on problems, need, public value, helping, narrative, and learning. Work through a fictional service change, then inspect the sources.</p></article>',
        '<section class="resource-pathways"><h2>' + link(REGISTER, 'The Art of Change Making') + '</h2><p>73 article destinations with primary-source reading limits and the current review queue.</p></section>',
        '<p>' + link(ROUTE, 'Whose change, whose evidence?') + ' – a six-reading comparison with practical questions and source limits.</p>',
        '<section><h2>' + link(ROUTE, '1 December 2026 · Change-making guide 1.0') + '</h2><p>Six readings, a 73-article review register, and a portable HTML guide. The guide was introduced at graph and reader release 0.45. Its initial queue contained 67 article accounts; later progress is recorded in the source register. Four primary works in that guide were only partly read.</p></section>',
        '<section><h2>' + link(ROUTE, 'Companion guide 1.0 · 1 December 2026') + '</h2><p>Whose change, whose evidence? Six practical readings and a 73-destination review register, introduced with graph release 0.45.</p></section>'
    ]
    for (filename, anchor), teaser in zip(anchors, teasers):
        file = DOCS / filename
        file.write_text(marked(file.read_text(encoding='utf-8'), teaser, anchor), encoding='utf-8')
    sitemap = DOCS / 'sitemap.xml'
    text = sitemap.read_text(encoding='utf-8')
    for route in [ROUTE, REGISTER]:
        url = 'https://transduction.systems' + route
        if url not in text:
            text = text.replace('</urlset>', '<url><loc>' + url + '</loc><lastmod>2026-12-01</lastmod></url></urlset>')
    sitemap.write_text(text, encoding='utf-8')
    manifest = {'guide_edition': '1.0', 'graph_release': release, 'developed_readings': len(records), 'inventory_records': len(incoming), 'full_primary_readings': 2, 'partial_primary_readings': 4, 'routes': [ROUTE, REGISTER], 'graph_changes': 0, 'canonical_request': packet['canonical_request']}
    (DOCS / REGISTER.strip('/') / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    for filename, heading in [('documentation/NEXT_WORK.md', '# Next work'), ('documentation/TANGLE_STATE.md', '# Current Tangle state')]:
        file = ROOT / filename
        note = '\n## Change-making reading guide 1.0\n\nThe 1 December 2026 commission authorises a six-reading comparison and 73-destination source register. The guide is `/reading/whose-change-whose-evidence/`; the register is `/library/art-of-change-making/`. Six core pages are read. Two separate primary sources were fully readable and four were inspected with stated access limits. The initial 67-page queue is historical; later progress is recorded in the current source register. Inventory is not substantive review. This companion adds no canonical node, profile, edge, claim, evidence, or journey and confers no editorial acceptance. It was introduced with atlas graph and reader release 0.45; later atlas releases have their own records. Source-owner-reviewed artefacts, adventure, old routes, and contribution privacy are preserved.\n\nThe packet is `sources/change-readings/`. Local source/build/browser results and publication identity are separate evidence; consult the current validation logs, Publish workflow, and deployment manifest before claiming publication. Complete unresolved primary reading and use the current source register for later bounded packets; no private corpus import is authorised.\n'
        file.write_text(marked(file.read_text(encoding='utf-8'), note, heading), encoding='utf-8')
    (ROOT / 'documentation/feedback-ledger.md').write_bytes((SOURCE / 'feedback-ledger.md').read_bytes())
    print('Change-making reader: 6 developed readings, 73 inventory records; canonical graph unchanged.')
    if (ROOT / 'sources/change-readings-stage2/evidence-packet.json').is_file():
        from build_change_readings_stage2 import main as build_supplement
        build_supplement()


if __name__ == '__main__':
    main()
