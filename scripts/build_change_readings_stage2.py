#!/usr/bin/env python3
"""Project a bounded reading supplement; leave canonical graph and first guide intact."""
import json
import re
from html import escape
from pathlib import Path

from build_readable_atlas import page

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
SOURCE = ROOT / 'sources/change-readings-stage2'
ROUTE = '/reading/who-can-change-what/'
REGISTER = '/library/art-of-change-making/'
FIRST = '/reading/whose-change-whose-evidence/'
MARK = 'change-readings-stage2-20261202'
CSS = '''
.reading-note{scroll-margin-top:1rem}.reading-note h2{margin-top:2rem}
details{margin:1rem 0}summary{cursor:pointer;min-height:44px;padding:.6rem 0}
a,p,li,dd{overflow-wrap:anywhere}a:focus-visible,summary:focus-visible{outline:3px solid #9b252d;outline-offset:3px}
.route-menu a{display:inline-block;padding:.5rem 0}.comparison{border-collapse:collapse;width:100%}
.comparison th,.comparison td{text-align:left;vertical-align:top;padding:.6rem;border-bottom:1px solid #b9aca0}
.mobile-label{display:none}.scope{border-left:4px solid #9b252d;padding-left:1rem}
@media(max-width:640px){.comparison,.comparison tbody{display:block}.comparison caption{display:block;text-align:left}
.comparison thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.comparison tbody tr{display:block;border:1px solid #b9aca0;padding:.7rem;margin:.7rem 0}
.comparison tbody th,.comparison tbody td{display:block;border:0;padding:.35rem 0}.mobile-label{display:inline;font-weight:bold}}
'''


def text(value):
    if isinstance(value, list):
        return ' '.join(str(item) for item in value)
    return str(value or '')


def p(value):
    return '<p>' + escape(text(value)) + '</p>'


def a(href, label, attrs=''):
    return '<a href="' + escape(href, quote=True) + '"' + attrs + '>' + escape(label) + '</a>'


def list_html(values, tag='ul'):
    return '<' + tag + '>' + ''.join('<li>' + escape(text(value)) + '</li>' for value in values) + '</' + tag + '>'


def marked(original, content, anchor):
    pattern = r'<!-- ' + MARK + r' -->.*?<!-- /' + MARK + r' -->'
    existing = list(re.finditer(pattern, original, flags=re.S))
    assert len(existing) <= 1, 'Duplicate owned insertion block: ' + MARK
    if existing:
        match = existing[0]
        return original[:match.start()] + '<!-- ' + MARK + ' -->' + content + '<!-- /' + MARK + ' -->' + original[match.end():]
    original = re.sub(r'\n?<!-- ' + MARK + r' -->.*?<!-- /' + MARK + r' -->\n?', '', original, flags=re.S)
    if re.fullmatch(r'#[A-Za-z][\w:.-]*', anchor):
        match = re.search(r'<h2\b[^>]*\bid="' + re.escape(anchor[1:]) + r'"[^>]*>.*?</h2>', original, flags=re.S)
        assert match, 'Missing insertion anchor: ' + anchor
        end = match.end()
    else:
        assert anchor in original, 'Missing insertion anchor: ' + anchor
        end = original.index(anchor) + len(anchor)
    return original[:end] + '\n<!-- ' + MARK + ' -->' + content + '<!-- /' + MARK + ' -->\n' + original[end:]


def reverse():
    """Remove only this projection's owned discovery/state blocks for historical gates."""
    names = ['docs/index.html', 'docs/library/index.html', 'docs/journeys/index.html', 'docs/updates/index.html', 'docs/versions/index.html', 'documentation/NEXT_WORK.md', 'documentation/TANGLE_STATE.md']
    for name in names:
        path = ROOT / name
        if path.exists():
            original = path.read_text(encoding='utf-8')
            clean = re.sub(r'\n?<!-- ' + MARK + r' -->.*?<!-- /' + MARK + r' -->\n?', '', original, flags=re.S)
            if clean != original:
                path.write_text(clean, encoding='utf-8')


def write(route, title, description, body, release):
    folder = DOCS / route.strip('/')
    folder.mkdir(parents=True, exist_ok=True)
    html = page(title, description, route, body, release)
    html = html.replace('</head>', '<style>' + CSS + '</style></head>', 1)
    html = html.replace('Graph research edition ' + release, 'Reading supplement 1.0 · 2 December 2026 · Graph research edition ' + release)
    (folder / 'index.html').write_text(html, encoding='utf-8')
    return html


def source_details(source, label):
    body = '<details class="source-detail" id="source-' + escape(source['id'], quote=True) + '"><summary>' + escape(label + ': ' + source['title']) + '</summary>'
    body += '<p>' + a(source['url'], 'Open the original source', ' data-original-source="true"') + '</p>'
    authors = source.get('authors') or []
    body += p('Authors/byline: ' + (text(authors) if authors else 'no individual page byline established.'))
    if source.get('publisher'):
        body += p('Publisher: ' + source['publisher'])
    if source.get('author_note'):
        body += p('Attribution note: ' + source['author_note'])
    body += p('Publication date: ' + str(source.get('date') or 'not established') + '. ' + text(source.get('date_note')))
    if source.get('publication_note'):
        body += p(source['publication_note'])
    if source.get('theory_attribution_as_displayed'):
        body += p('The page attributes the discussed theory to: ' + text(source['theory_attribution_as_displayed']))
    body += p('Locator: ' + source['locator']) + p('Reading scope: ' + source['reading_status'] + '. ' + text(source.get('scope_read')))
    body += p('Reuse: ' + source['rights'])
    if source.get('verification_notes'):
        body += p('Inspection notes: ' + text(source['verification_notes']))
    if source.get('limitations'):
        body += p('Limits: ' + text(source['limitations']))
    return body + '</details>'


def journey_html(journey, records, standalone=False):
    ident = journey['id']
    body = '<section id="journey-' + ident + '" aria-label="' + escape(journey['title'], quote=True) + '">'
    if not standalone:
        body += '<h2>' + escape(journey['title']) + '</h2>'
    body += p(journey['question']) + p(journey['case'])
    body += '<ol class="route-steps">'
    for step in journey['steps']:
        row = records[step['reading']]
        href = ROUTE + '#' + row['id'] if standalone else '#' + row['id']
        body += '<li><h3>' + a(href, row['title']) + '</h3>' + p(step['task']) + p('Keep: ' + step['output']) + '</li>'
    body += '</ol><h3>What changes when you compare them</h3>' + p(journey['comparison'])
    body += '<h3>A working record</h3>' + list_html(journey['worksheet']) + '<h3>When to stop or change the invitation</h3>' + p(journey['stop_rule']) + '<h3>Check your decision</h3>' + p(journey['check'])
    return body + '</section>'


def comparison(journey, records):
    body = '<table class="comparison" role="table"><caption>' + escape(journey['title']) + ': different questions and limits</caption><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Reading</th><th scope="col" role="columnheader">Useful question</th><th scope="col" role="columnheader">Avoid when</th></tr></thead><tbody role="rowgroup">'
    for step in journey['steps']:
        row = records[step['reading']]
        use = row['practical_use']
        body += '<tr role="row"><th scope="row" role="rowheader">' + a('#' + row['id'], row['title']) + '</th><td role="cell"><span class="mobile-label" aria-hidden="true">Question: </span>' + escape(use['question']) + '</td><td role="cell"><span class="mobile-label" aria-hidden="true">Avoid when: </span>' + escape(use['when_not']) + '</td></tr>'
    return body + '</tbody></table>'


def main():
    packet = json.loads((SOURCE / 'evidence-packet.json').read_text(encoding='utf-8'))
    routes = json.loads((SOURCE / 'journeys.json').read_text(encoding='utf-8'))
    inventory = json.loads((ROOT / 'sources/change-readings/article-inventory.json').read_text(encoding='utf-8'))
    first = json.loads((ROOT / 'sources/change-readings/evidence-packet.json').read_text(encoding='utf-8'))
    data = json.loads((DOCS / 'assets/public-data.json').read_text(encoding='utf-8'))
    release = str(data['meta']['release'])
    records = {row['id']: row for row in packet['records']}
    assert len(records) == len(packet['records']) == 12
    assert {step['reading'] for journey in routes['journeys'] for step in journey['steps']} == set(records)
    old_urls = {row['core']['url'] for row in first['records']}
    new_urls = {row['core']['url'] for row in records.values()}
    assert len(new_urls) == 12 and not old_urls & new_urls
    assert new_urls <= {row['url'] for row in inventory['items']}
    body = p('Start with a decision someone can actually change. The routes use a fictional advice service to compare participation, learning, and work across organisations. Each reading links its core article and separate primary sources, with the inspection limits stated.')
    scope = '<details class="scope"><summary>Reading scope and source limits</summary>' + p('Twelve more Leadership Centre articles have developed source accounts here. Separate primary works are linked with exact reading scopes; selected chapters, excerpts, and abstracts are not labelled whole-book or whole-paper reading. The comparisons, fictional cases, and exercises are editorial applications, not evaluated intervention protocols. Human editorial acceptance remains open.') + '<p>' + a(FIRST, 'Whose change, whose evidence? The first six readings') + ' · ' + a(REGISTER, 'Current 73-destination reading register') + '</p></details>'
    body += '<nav class="route-menu" aria-label="Choose a practical route"><h2>Start with your decision</h2><ul>'
    for journey in routes['journeys']:
        body += '<li>' + a('#journey-' + journey['id'], journey['title']) + ' · ' + a(ROUTE + journey['id'] + '/', 'Open this route on its own') + '</li>'
    body += '</ul></nav>'
    body += scope
    for journey in routes['journeys']:
        body += journey_html(journey, records) + comparison(journey, records)
    body += '<nav class="route-menu" aria-label="Twelve reading accounts"><h2>Find a reading</h2>' + list_html([])
    body += '<ul>' + ''.join('<li>' + a('#' + row['id'], row['title']) + '</li>' for row in records.values()) + '</ul></nav>'
    for row in records.values():
        source_titles = {source['id']: source['title'] for source in [row['core'], *row['primary_sources']]}
        body += '<article class="reading-note" id="' + row['id'] + '"><h2>' + escape(row['title']) + '</h2><h3>Source account</h3>' + p(row['account'])
        body += '<h3>Claims and their evidence</h3><ul class="evidence-claims">'
        for claim in row['claims']:
            sources = ' · '.join(a('#source-' + ident, source_titles[ident]) for ident in claim['source_ids'])
            body += '<li>' + p(claim['text']) + p(claim['status'] + '. Locator: ' + text(claim['locators'])) + '<p>' + sources + '</p>' + p('Limit: ' + text(claim.get('limit'))) + '</li>'
        body += '</ul>'
        use = row['practical_use']
        body += '<h3>Try a bounded application</h3>' + p(use['question']) + p('Useful when: ' + use['when_useful']) + list_html(use['steps'], 'ol')
        body += p('Avoid when: ' + use['when_not']) + p('Failure case: ' + use['failure_case']) + p('Check: ' + use['check'])
        body += '<h3>Keep the distinction</h3>' + p(row['comparison_notes'])
        body += source_details(row['core'], 'Leadership Centre article')
        for source in row['primary_sources']:
            body += source_details(source, 'Separate primary source')
        if row.get('unresolved'):
            body += '<h3>Still unresolved</h3>' + list_html(row['unresolved'])
        body += '<p>' + a('#journey-' + row['journey'], 'Return to the practical route') + ' · ' + a('#', 'Back to the beginning') + '</p></article>'
    body += '<section id="corrections"><h2>Sources, corrections, and offline use</h2><p>' + a(ROUTE + 'portable-guide.html', 'Download the complete supplement for offline reading', ' download="Who can change what guide 1.0.html"') + ' · ' + a(REGISTER + 'stage2-evidence.json', 'Inspect the source evidence (JSON)') + ' · ' + a('/#view=contribute', 'Contribute a correction with a source') + '</p>' + p('The offline file contains original accounts, cases, and exercises. Linked works and atlas pages need a connection and retain their own rights. No third-party article text, images, books, or recordings are bundled.') + '</section>'
    html = write(ROUTE, routes['title'], routes['description'], body, release)
    portable = html.replace('<link rel="stylesheet" href="/assets/readable-atlas.css">', '<style>' + (DOCS / 'assets/readable-atlas.css').read_text(encoding='utf-8') + '</style>')
    for journey in routes['journeys']:
        portable = portable.replace(a(ROUTE + journey['id'] + '/', 'Open this route on its own'), a('#journey-' + journey['id'], 'Read this route in this file'))
    portable = portable.replace(a(REGISTER + 'stage2-evidence.json', 'Inspect the source evidence (JSON)'), 'Machine-readable source records are included in the offline ZIP')
    portable = portable.replace('<link rel="icon" href="/favicon.svg">', '').replace('</head>', '<meta name="tangle-export" content="offline"></head>', 1)
    portable = re.sub(r'href="(/[^"\s]*)"', lambda match: 'href="https://transduction.systems' + match[1] + '"', portable)
    (DOCS / ROUTE.strip('/') / 'portable-guide.html').write_text(portable, encoding='utf-8')
    for journey in routes['journeys']:
        child_body = p('Fictional case and original exercise; source accounts and reading limits are linked below.') + journey_html(journey, records, True) + '<details><summary>Evidence and use limits</summary>' + p(routes['status']) + '</details><p>' + a(ROUTE, 'Compare all twelve readings and inspect their sources') + ' · ' + a('/#view=contribute', 'Contribute a correction with a source') + '</p>'
        write(ROUTE + journey['id'] + '/', journey['title'], journey['question'], child_body, release)

    developed = {row['core']['url']: (FIRST + '#' + row['id'], row['title'], 'First guide, 1 December 2026') for row in first['records']}
    developed.update({row['core']['url']: (ROUTE + '#' + row['id'], row['title'], 'Supplement, 2 December 2026') for row in records.values()})
    queue = len(inventory['items']) - len(developed)
    body = p('The 73-destination inventory now has 18 developed core-page accounts: six in the first guide and twelve in this supplement. The remaining 55 core accounts are queued. Each developed account records its separate primary-source reading limits. This is a reading register, not evidence of complete corpus research or human editorial acceptance.')
    body += '<p>' + a(FIRST, 'Whose change, whose evidence? Six readings') + ' · ' + a(ROUTE, 'Who can change what? Twelve further readings') + '</p>'
    body += '<aside class="status"><h2>Source quality and rights</h2>' + p(inventory['catalogue_warning']) + p(inventory['publication_dates']) + p(inventory['rights']) + p('Some core pages contain placeholder prose, unclear bylines, or mismatched linked resources. The affected accounts identify those observations. Their separate primary sources are comparators, not guessed origins of a diagram or proof of a page author.') + '</aside><ul class="connections">'
    status_rows = []
    for item in inventory['items']:
        selected = developed.get(item['url'])
        status = 'Developed core-page account; primary reading scope and unresolved questions are disclosed.' if selected else 'Core-page account remains queued. Retrieval or a catalogue title is not substantive review.'
        body += '<li><h2>' + a(item['url'], item['title']) + '</h2>' + p(status)
        if selected:
            body += '<p>' + a(selected[0], 'Read the account, application, and source limits') + '</p>' + p(selected[2])
        body += '</li>'
        status_rows.append({'url': item['url'], 'title': item['title'], 'status': 'developed core account' if selected else 'queued', 'reading_url': selected[0] if selected else None})
    body += '</ul><section><h2>Historical snapshots</h2><p>' + a(REGISTER + 'evidence.json', 'First six-reading evidence packet') + ' · ' + a(REGISTER + 'inventory.json', '1 December destination inventory') + ' · ' + a(REGISTER + 'availability.json', 'Dated availability check') + ' · ' + a(REGISTER + 'stage2-evidence.json', 'Twelve-reading supplement evidence') + ' · ' + a(REGISTER + 'review-status.json', 'Current 18/55 reading register') + '</p></section>'
    write(REGISTER, 'The Art of Change Making: reading and review register', '73 destinations: 18 developed core accounts and 55 queued, with primary-source limits.', body, release)
    folder = DOCS / REGISTER.strip('/')
    (folder / 'stage2-evidence.json').write_bytes((SOURCE / 'evidence-packet.json').read_bytes())
    (folder / 'stage2-journeys.json').write_bytes((SOURCE / 'journeys.json').read_bytes())
    manifest = {'edition': '1.0', 'date': '2026-12-02', 'guide_route': ROUTE, 'graph_changes': 0, 'canonical_journey_changes': 0, 'new_core_accounts': len(records), 'total_core_accounts': len(developed), 'queued_core_accounts': queue, 'primary_reading_scope': 'See each source record; no aggregate full-book/full-paper claim.', 'rows': status_rows}
    (folder / 'review-status.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    catalogue_path = DOCS / 'library/catalogue.json'
    catalogue = json.loads(catalogue_path.read_text(encoding='utf-8'))
    for row in records.values():
        matches = [old for old in catalogue['records'] if old['url'].rstrip('/') == row['core']['url'].rstrip('/')]
        assert len(matches) == 1, 'Preserve one existing source identity: ' + row['core']['url']
        matches[0].update(summary=row['account'], review='Developed core account, 2 December 2026. Separate primary scopes and unresolved questions are disclosed. Core-page publisher recorded separately from discussed thinkers.', locator=row['core']['locator'], reading_url=ROUTE + '#' + row['id'])
    catalogue['counts']['art_of_change_making_developed_core_accounts'] = len(developed)
    catalogue['counts']['art_of_change_making_queued_core_accounts'] = queue
    catalogue_path.write_text(json.dumps(catalogue, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    teaser = '<section><h2>' + a(ROUTE, 'Who can change what?') + '</h2><p>Twelve further readings and three practical routes through participation, learning, and collective action. Eighteen core accounts developed; 55 remain queued. Primary-source limits stay visible.</p></section>'
    for filename, anchor in [('index.html', '#practicalRoutesTitle'), ('library/index.html', '</header>'), ('journeys/index.html', '</h1>'), ('updates/index.html', '</h1>'), ('versions/index.html', '</h1>')]:
        path = DOCS / filename
        content = teaser.replace('<section><h2>', '<article><h3>').replace('</h2>', '</h3>').replace('</section>', '</article>') if filename == 'index.html' else teaser
        path.write_text(marked(path.read_text(encoding='utf-8'), content, anchor), encoding='utf-8')
    sitemap = DOCS / 'sitemap.xml'
    sitemap_text = sitemap.read_text(encoding='utf-8')
    all_routes = [ROUTE] + [ROUTE + journey['id'] + '/' for journey in routes['journeys']]
    for route in all_routes:
        url = 'https://transduction.systems' + route
        if '<loc>' + url + '</loc>' not in sitemap_text:
            sitemap_text = sitemap_text.replace('</urlset>', '<url><loc>' + url + '</loc><lastmod>2026-12-02</lastmod></url></urlset>')
    sitemap.write_text(sitemap_text, encoding='utf-8')
    note = '\n## Who can change what? Reading supplement 1.0\n\nTwelve additional Art of Change Making core accounts, three editorial practical routes, and per-source primary reading limits are generated from sources/change-readings-stage2/. The first six-reading guide and canonical graph are unchanged by this projection. The current register is 18 developed core accounts and 55 queued. These figures do not confer human editorial acceptance or establish full primary-book/paper reading. Publication identity and actual live checks are separate evidence.\n\nThe current 2 December publication packet follows Benjamin\'s explicit request to publish Transduction and check the running feedback actions. It includes the history-preservation repair, the staged method-choice aid, the missing-path search repair, and an updated maintained events pin. The bounded implementation and still-open corpus, rights, and human-review obligations are recorded in documentation/discussion-actions-20261202.md. Complete exact-head source/browser gates, normal publication, and independent live checks before claiming it is public.\n'
    for filename, anchor in [('documentation/NEXT_WORK.md', '# Next work'), ('documentation/TANGLE_STATE.md', '# Current Tangle state')]:
        path = ROOT / filename
        path.write_text(marked(path.read_text(encoding='utf-8'), note, anchor), encoding='utf-8')
    print('Reading supplement: 12 new core accounts, 3 practical routes; register18/55; no canonical graph changes.')


if __name__ == '__main__':
    main()
