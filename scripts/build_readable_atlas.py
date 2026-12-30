#!/usr/bin/env python3
"""Publish readable entry/journey pages from the already-public atlas projection.

No new research, acceptance decisions, or third-party source texts are added.
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path
from urllib.parse import quote
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
BASE = 'https://transduction.systems'
MARKER = 'readable-atlas-20261105'


def esc(value):
    return html.escape(str(value or ''), quote=True)


def unpack(value):
    if isinstance(value, list):
        return value
    try:
        parsed = json.loads(value or '[]')
        return parsed if isinstance(parsed, list) else []
    except (ValueError, TypeError):
        return []


REVIEW_LABELS = {
    'research_pass_needs_editor': 'awaiting editorial review',
    'curator_checked_public_sources': 'the curator checked the public sources',
    'specialist_review_not_recorded': 'no specialist review on record',
    'independent_review_not_recorded': 'no independent review on record',
    'source_scoped_research_pass': 'research covers the sources listed',
    'source_scoped_ai_assisted': 'AI-assisted research on the sources listed',
    'original_practice_material_specialist_review_not_recorded': 'original practice material, with no specialist review on record',
    'source_scoped_report_review_complete': 'review against the sources in the report is complete',
    'official_toc_bibliographic_first_pass': 'initial catalogue record from the published contents',
    'official_toc_bibliographic_inventory': 'catalogued from the published contents',
    'doncaster_lineage_source_checked': 'sources checked for the Doncaster account',
    'first_person_lineage_source_checked': 'checked against a first-person account',
    'official_and_interview_sources_checked': 'official records and interviews checked',
    'official_practice_sources_checked': 'checked against the published practice materials',
    'provisional_self_reported_unpublished': 'provisional, from an unpublished first-person account',
    'located_public_record': 'public record located',
    'checked': 'source checked',
    'source_scope_checked': 'scope of the source checked',
    'specific_access_and_content_limit_recorded': 'access and content limits documented',
    'checked_for_doncaster_lineage': 'checked for the Doncaster account',
    'original_material_and_source_boundary_recorded': 'original material and its scope documented',
    'report_reviewed_against_public_sources': 'report checked against public sources',
    'passage_checked_research_pass': 'the cited passage was checked',
    'public_file_identity_checked': 'identity of the public file checked',
    'source_scoped_summary': 'summary of the cited source',
    'passage_checked': 'the cited passage was checked',
    'candidate': 'proposed',
    'legacy_unverified': 'earlier record awaiting verification',
}

def human(value):
    return REVIEW_LABELS.get(value, str(value or 'no review on record').replace('_', ' '))



def reader_note(note):
    versions = {
        'Prepared with AI assistance. Publication authorised by Benjamin P Taylor. No independent specialist review or source-provider endorsement is claimed.': 'Benjamin P Taylor authorised this AI-assisted account. There is no record of independent specialist review or endorsement by the source provider.',
        'Developed from public primary, institutional and publisher sources. Open to correction, rival interpretation and stronger evidence.': 'Sources include original publications and records from institutions and publishers.',
        'AI-assisted source reading. Human curator: Benjamin P Taylor. New claims remain candidates.': 'Benjamin P Taylor curates this account. AI assisted with reading the sources. New claims await review.',
        'Developed from public primary, institutional, publisher and project sources. First-party source roles and independent evidential limits are stated explicitly.': 'The account draws on original work and on public records from publishers, institutions, and the projects themselves.',
        'Prepared with AI assistance from the named public records and the public report. The report review is complete; open checks are future research, not missing entry work. Independent specialist review is not recorded.': 'AI assisted with a completed review of the report against the listed public records. Further questions remain open. There is no record of independent specialist review.',
        'Developed from cited public sources. The entry remains open to correction, rival accounts and stronger evidence.': 'This account draws on the public sources listed above.',
        'Readable orientation and evidence-backed first pass. Not accepted scholarly consensus until named review is recorded.': 'This preliminary account draws on the sources listed above. It awaits review.',
        'Readable orientation and evidence-backed first pass. Named editorial review is still required before canonical acceptance.': 'This preliminary account awaits editorial review.',
        'Primary passages checked for this bounded research pass. Exposition and editorial comparisons remain distinct; named editorial acceptance is not implied by publication.': 'The research checked the passages listed above. Editorial acceptance remains open.',
        'Public account based on named sources; documentary provenance, interpretation and evaluative claims are kept distinct.': 'The account identifies its sources and distinguishes the interpretation offered here from the claims those sources make.',
        'Source passages inspected for this account. Practice questions are editorial applications. Curator review pending.': 'The research checked the cited passages. The curator has yet to review this account. The practice questions are the atlas’s own.',
        'Prepared with AI assistance; source-scoped first pass. Curator: Benjamin P Taylor.': 'AI assisted with the initial reading of the cited sources. Benjamin P Taylor curates the atlas.',
    }
    return versions.get(note, note)


def structured(record):
    """Decode the source's legacy list fields for ordinary JSON consumers."""
    fields = {'aliases', 'source_ids', 'evidence_ids', 'set_tags', 'espoused_labels',
              'observed_clusters', 'geographies', 'key_distinctions',
              'historical_lineage', 'logical_antecedents', 'dependent_subsequents',
              'practice_connections', 'espoused_lineages', 'common_misreadings',
              'open_checks', 'supporting_source_ids', 'supporting_evidence_ids',
              'contradicting_source_ids', 'contradicting_evidence_ids', 'creators'}
    result = {}
    for key, value in record.items():
        if key in fields:
            decoded = unpack(value)
            # Preserve a legacy plain-text value rather than silently dropping it.
            result[key] = decoded if decoded or not value or value == '[]' else [value]
        else:
            result[key] = value
    return result


def route(kind, ident):
    # Preserve canonical Unicode letters (for example Gödel) in a single safe path segment.
    if not re.fullmatch(r'[\w-]+', ident):
        raise ValueError('Unsafe atlas identifier: ' + ident)
    return f'/{kind}/{ident}/'


def write(relative, text):
    target = DOCS / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding='utf-8')


def paragraph(value):
    return '<p>' + esc(value) + '</p>' if value else ''


def page(title, description, path, body, release, edition_label='Graph research edition', dependency_links=False):
    dependency_css = '<link rel="stylesheet" href="/assets/dependency-reader.css">' if dependency_links else ''
    dependency_nav = '<a href="/dependencies/">Predecessors and dependents</a>' if dependency_links else ''
    return f'''<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)} | The Necessary Tangle</title><meta name="description" content="{esc(description[:260])}">
<meta name="author" content="Benjamin P Taylor"><meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description[:260])}"><meta property="og:url" content="{BASE}{path}">
<link rel="canonical" href="{BASE}{path}"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/assets/readable-atlas.css">{dependency_css}
</head><body class="readable-atlas"><a class="skip-link" href="#main">Skip to content</a>
<header><a class="brand" href="/">The Necessary Tangle</a><nav aria-label="Main navigation"><a href="/entries/">Entries</a>{dependency_nav}<a href="/journeys/">Reading journeys</a><a href="/systems-thinking/claim-lab/">Test a claim</a><a href="/systems-thinking/practice/">Practice</a><a href="/library/">Sources</a></nav></header>
<main id="main"><p class="eyebrow">{esc(edition_label)} {esc(release)}</p><h1>{esc(title)}</h1>{body}</main>
<footer><p><a href="https://antlerboy.com/">Benjamin P Taylor</a> is responsible for the atlas’s editorial decisions. AI assists with research and publishing.</p>
<p>Original atlas text and data: <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Linked works retain their authorship and terms. <a href="/stewardship/">Responsibility and maintenance</a> · <a href="/#view=contribute">Suggest a correction</a>.</p></footer>
<a class="update-thread-dot" href="https://github.com/antlerboy/the-necessary-tangle/issues/2" target="_blank" rel="noopener" aria-label="Open updates"></a></body></html>'''


def change_guide_teaser(filename):
    """Retain the existing companion link when rebuilding its host page."""
    file = DOCS / filename
    if not file.exists():
        return ''
    text = file.read_text(encoding='utf-8')
    matches = list(re.finditer(r'<!-- (change-readings-(?:20261201|stage2-20261202)) -->.*?<!-- /\1 -->', text, flags=re.S))
    if not matches:
        return ''
    for previous, following in zip(matches, matches[1:]):
        assert not text[previous.end():following.start()].strip(), 'Companion blocks must remain adjacent at their shared insertion point'
    start, end = matches[0].start(), matches[-1].end()
    if start and text[start - 1] == '\n':
        start -= 1
    if end < len(text) and text[end] == '\n':
        end += 1
    return text[start:end]


def main():
    manifest_path = DOCS / 'entries/manifest.json'
    previous_routes = json.loads(manifest_path.read_text(encoding='utf-8')).get('routes', []) if manifest_path.exists() else []
    data = json.loads((DOCS / 'assets/public-data.json').read_text(encoding='utf-8'))
    release = data['meta']['release']
    from dependency_model import DependencyIndex
    dependency_index = DependencyIndex(data) if data.get('biographies_107_45') else None
    redirects = data.get('canonical_redirects', {})
    nodes = {n['id']: n for n in data['nodes'] if n.get('public_visibility') == 'public' and redirects.get(n['id'], n['id']) == n['id']}
    profiles = {p['node_id']: p for p in data['profiles'] if p['node_id'] in nodes}
    sources = {s['id']: s for s in data['sources']}
    evidence = {e['id']: e for e in data['evidence']}
    edges = [e for e in data['edges'] if e['source'] in nodes and e['target'] in nodes]
    journeys = data['journeys']
    urls = ['/entries/', '/journeys/', '/stewardship/']
    records = []

    def node_link(ident):
        n = nodes.get(ident)
        return route('entries', ident) if ident in profiles else '/#view=item&id=' + quote(ident)

    def source_html(ident):
        source = sources.get(ident)
        if not source:
            return '<li>Source record unavailable: ' + esc(ident) + '</li>'
        url = source.get('url', '')
        title = '<a href="' + esc(url) + '">' + esc(source['title']) + '</a>' if url.startswith(('https://', 'http://')) else esc(source['title']) + ' · No public link'
        if 'syscoi_relationships_47' in data and ident.startswith('src_syscoi_post_'):
            key = ident.removeprefix('src_syscoi_post_')
            if any(str(p['post_id']) == key for p in data['syscoi_intake']['posts']):
                title += ' · <a href="/library/syscoi/#post-' + esc(key) + '">Read the passage notes</a>'
        return '<li>' + title + ' <small>(' + esc(human(source.get('review_status'))) + ')</small></li>'

    sections = [('Summary', 'summary'), ('Implications for practice', 'why_it_matters'), ('Key distinctions', 'key_distinctions'), ('Historical development', 'historical_lineage'), ('Ideas it depends on', 'logical_antecedents'), ('Further developments', 'dependent_subsequents'), ('Connections to practice', 'practice_connections'), ('Common confusions', 'common_misreadings'), ('Further checks', 'open_checks')]
    for ident, profile in sorted(profiles.items(), key=lambda pair: nodes[pair[0]]['label'].casefold()):
        node = nodes[ident]
        title = node['label']
        path = route('entries', ident)
        urls.append(path)
        definition = profile.get('canonical_definition') or node.get('canonical_definition') or node.get('description') or ''
        source_ids = list(dict.fromkeys(unpack(node.get('source_ids')) + unpack(profile.get('source_ids'))))
        attached = [e for e in edges if ident in (e['source'], e['target'])]
        claims = [c for c in data.get('claims', []) if ident in (c.get('subject_id'), c.get('object_id'))]
        evidence_ids = list(dict.fromkeys(unpack(profile.get('evidence_ids')) + [eid for edge in attached for eid in unpack(edge.get('evidence_ids'))] + [eid for claim in claims for key in ('supporting_evidence_ids', 'contradicting_evidence_ids') for eid in unpack(claim.get(key))]))
        source_ids = list(dict.fromkeys(source_ids + [sid for edge in attached for sid in unpack(edge.get('source_ids'))] + [evidence[eid]['source_id'] for eid in evidence_ids if eid in evidence] + [sid for claim in claims for key in ('supporting_source_ids', 'contradicting_source_ids') for sid in unpack(claim.get(key))]))
        body = paragraph(definition)
        profile_status = profile.get('review_status') or profile.get('profile_status')
        entry_status = node.get('review_status')
        review = '<aside id="review" class="status"><h2>Review status</h2>'
        if profile_status == entry_status:
            review += paragraph(human(profile_status)[:1].upper() + human(profile_status)[1:] + '.')
        else:
            review += paragraph('Account: ' + human(profile_status) + '. Catalogue entry: ' + human(entry_status) + '.')
        note = profile.get('editorial_note')
        if note:
            review += paragraph(reader_note(note))
        if profile.get('reviewed_by'):
            review += paragraph('Reviewer: ' + profile['reviewed_by'] + '.')
        if profile.get('last_researched'):
            review += paragraph('Research date: ' + profile['last_researched'] + '.')
        review += '</aside>'
        body += '<p class="actions"><a href="/#view=item&amp;id=' + esc(ident) + '">Open the interactive entry</a> · <a href="/#view=map&amp;focus=' + esc(ident) + '">Explore its map</a> · <a href="#review">Review status</a> · <a download href="record.json">Download the sourced record (JSON)</a></p>'
        if data.get('neighbourhoods_58'):
            body += '<p class="actions"><a href="/neighbourhoods/?entry=' + esc(ident) + '">Explore this neighbourhood and compare entries</a></p>'
        if ident in data.get('neighbourhoods_59', {}).get('member_ids', []):
            body += '<p class="actions"><a href="/neighbourhoods/societies/?member=' + esc(ident) + '">Find this organisation’s resources</a></p>'
        if ident in {'concept_multiple_overlap', 'concept_possible_links', 'publication_roberts_disadvantage',
                     'law_or_principle_network_power_law'} and 'neighbourhoods_59' in data:
            body += '<p class="actions"><a href="/neighbourhoods/counting/">Try the five categories example</a></p>'
        if ident in {'concept_response_options', 'publication_lissack_control', 'concept_passive_buffer',
                     'concept_variety_measure', 'concept_requisite_variety', 'person_w_ross_ashby',
                     'law_or_principle_law_of_requisite_variety'} and 'neighbourhoods_59' in data:
            body += '<p class="actions"><a href="/neighbourhoods/variety/">Try the compass exercise</a></p>'
        if dependency_index:
            body += dependency_index.html(ident, node_link)
        for heading, key in sections:
            value = profile.get(key)
            if value:
                values = unpack(value)
                body += '<section><h2>' + heading + '</h2>' + ('<ul>' + ''.join('<li>' + esc(v) + '</li>' for v in values) + '</ul>' if values else paragraph(value)) + '</section>'
        body += '<section><h2>Recorded connections</h2><ul class="connections">'
        for edge in attached:
            other = edge['target'] if edge['source'] == ident else edge['source']
            wording = nodes[edge['source']]['label'] + ' ' + (edge.get('plain_phrase') or human(edge.get('relation_type'))) + ' ' + nodes[edge['target']]['label']
            body += '<li><p><a href="' + esc(node_link(other)) + '">' + esc(wording) + '</a></p><p><small>Status: ' + esc(human(edge.get('claim_status'))) + ' · Relation: ' + esc(human(edge.get('relation_type'))) + '</small></p>'
            body += paragraph(edge.get('scope_conditions')) + paragraph('Locator: ' + edge['source_locator'] if edge.get('source_locator') else 'No statement-level locator recorded.')
            body += '<ul>' + ''.join(source_html(sid) for sid in unpack(edge.get('source_ids'))) + '</ul></li>'
        body += '</ul></section>'
        if claims:
            body += '<section><h2>Claims and disputes</h2><ul>'
            for claim in claims:
                body += '<li>' + paragraph(claim.get('statement')) + paragraph('Claim status: ' + human(claim.get('status')) + '. Review status: ' + human(claim.get('review_status')) + '.') + paragraph(claim.get('notes'))
                body += '<p>Supporting sources</p><ul>' + ''.join(source_html(sid) for sid in unpack(claim.get('supporting_source_ids'))) + '</ul>'
                contrary = unpack(claim.get('contradicting_source_ids'))
                if contrary:
                    body += '<p>Contradicting sources</p><ul>' + ''.join(source_html(sid) for sid in contrary) + '</ul>'
                body += '</li>'
            body += '</ul></section>'
        body += '<section><h2>Sources and passage locators</h2><ul>' + ''.join(source_html(sid) for sid in source_ids) + '</ul>'
        locators = [{'id': eid, 'source_id': evidence[eid]['source_id'], 'locator': evidence[eid].get('locator', ''), 'review_status': evidence[eid].get('review_status', '')} for eid in evidence_ids if eid in evidence]
        body += '<ul>' + ''.join('<li>' + esc(sources.get(e['source_id'], {}).get('title', e['source_id'])) + ': ' + esc(e['locator'] or 'No precise locator recorded') + ' · ' + esc(human(e['review_status'])) + '</li>' for e in locators) + '</ul></section>'
        body += review
        citation = f'Taylor, B. P. (2026). {title}. The Necessary Tangle, release {release}. {BASE}{path}'
        body += '<section><h2>Cite this entry</h2>' + paragraph(citation) + '<p>Include the release and review status when you quote or reuse this account.</p></section>'
        record = {'schema_version': '1.0', 'canonical_url': BASE + path, 'release': release, 'citation': citation, 'licence': 'CC BY-SA 4.0 for original atlas text and data; linked works retain their own terms', 'entry': node, 'profile': profile, 'connections': attached, 'claims': claims, 'sources': [sources[sid] for sid in source_ids if sid in sources], 'evidence_locators': locators, 'reuse_note': 'Preserve source attribution, scope, and review status. Source documents and evidence excerpts are excluded.'}
        for key in ('entry', 'profile'):
            record[key] = structured(record[key])
        for key in ('connections', 'claims', 'sources'):
            record[key] = [structured(item) for item in record[key]]
        records.append(record)
        write(path.strip('/') + '/index.html', page(title, definition, path, body, release, dependency_links=bool(dependency_index)))
        write(path.strip('/') + '/record.json', json.dumps(record, ensure_ascii=False, indent=2) + '\n')

    for journey in journeys:
        path = route('journeys', journey['id'])
        urls.append(path)
        body = paragraph(journey.get('subtitle')) + paragraph(journey.get('summary'))
        body += '<aside class="status"><p>The curator chose the order of these readings. Each entry gives sources for its historical connections.</p></aside>'
        body += '<p><a href="/#view=journeys&amp;id=' + esc(journey['id']) + '&amp;step=0">Follow this journey interactively</a></p><ol class="journey">'
        for step in journey.get('steps', []):
            ident = step['node_id']
            body += '<li><h2>' + esc(step.get('heading') or nodes.get(ident, {}).get('label', ident)) + '</h2>' + paragraph(step.get('narrative')) + '<p><a href="' + esc(node_link(ident)) + '">Read ' + esc(nodes.get(ident, {}).get('label', ident)) + '</a></p></li>'
        body += '</ol>' + paragraph(f'Taylor, B. P. (2026). {journey["title"]}. The Necessary Tangle, release {release}. {BASE}{path}')
        write(path.strip('/') + '/index.html', page(journey['title'], journey.get('summary', journey['title']), path, body, release))

    entry_list = '<p>This alphabetical index lists the atlas entries that have a full account and sources. Each title opens the account.</p><p><a download href="developed-records.json">Download the entries and their sources (JSON)</a> · <a href="/journeys/">Choose a reading journey</a></p><ul class="entry-index">'
    entry_list += ''.join('<li><a href="' + route('entries', ident) + '">' + esc(nodes[ident]['label']) + '</a> <small>· ' + esc(human(profile.get('review_status') or profile.get('profile_status'))) + '</small></li>' for ident, profile in sorted(profiles.items(), key=lambda p: nodes[p[0]]['label'].casefold())) + '</ul>'
    write('entries/index.html', page('Atlas entries with sources', 'Systems, cybernetics, and complexity entries, with sources and review status.', '/entries/', entry_list, release))
    write('entries/developed-records.json', json.dumps({'schema_version': '1.0', 'release': release, 'record_count': len(records), 'records': records}, ensure_ascii=False, indent=2) + '\n')
    journey_list = '<p>Each reading list takes up a question and gives a reason for reading its entries together.</p><ul>' + ''.join('<li><h2><a href="' + route('journeys', j['id']) + '">' + esc(j['title']) + '</a></h2>' + paragraph(j.get('summary')) + '</li>' for j in journeys) + '</ul>'
    write('journeys/index.html', page('Choose a reading journey', 'Reading lists on systems thinking, cybernetics, and complexity.', '/journeys/', change_guide_teaser('journeys/index.html') + journey_list, release))
    stewardship = """<p>Benjamin P Taylor curates the atlas and is responsible for its editorial decisions and publication.</p>
<h2>Correct an entry or connection</h2>
<p>A question, a missing source, or a specific correction can start a review. Give the URL and the statement you’re questioning. Add your proposed change, the source and passage that support it, and any limits or competing interpretations that affect the claim.</p>
<p><a href="/#view=contribute">Send a correction or question</a>.</p>
<h2>Maintaining the record</h2>
<p>Corrections belong in the maintained atlas data or the release script that generates it. The reading pages, interactive atlas, and downloads are built from that data.</p>
<p>A release needs its source and review records, existing interactive links, and calendar subscriptions to remain intact. Record failed source checks and unresolved questions.</p>
<h2>Responsibilities</h2>
<ul><li>Curator: decides what enters a release and remains responsible for its wording.</li>
<li>Contributors: identify the statement, propose a change, and give sources and locators where available.</li>
<li>Maintainers: build the pages and downloads, check links and accessibility, and preserve existing interactive routes.</li>
<li>Automated checks: test structure, consistency, links, and page behaviour.</li></ul>
<h2>Reuse</h2>
<p>Original atlas text and data use CC BY-SA 4.0. Entry downloads contain entries, connections, source metadata, and passage locators. Keep attribution, scope, release, and review status with reused records. Source documents and evidence excerpts aren’t included. Linked works keep their own terms.</p>"""
    write('stewardship/index.html', page('Responsibility and maintenance', 'Editorial responsibility, corrections, maintenance, and reuse of atlas records.', '/stewardship/', stewardship, release))

    home_path = DOCS / 'index.html'
    home = home_path.read_text(encoding='utf-8')
    companion_home = change_guide_teaser('index.html')
    home = re.sub(r'<!-- ' + MARKER + r' -->.*?<!-- /' + MARKER + r' -->', '', home, flags=re.S)
    cards = f'''<!-- {MARKER} --><section class="resource-pathways" aria-labelledby="practicalRoutesTitle" id="practical-routes"><h2 id="practicalRoutesTitle">Claims, methods, and sources</h2><div class="grid card-grid three"><article class="card"><h3><a href="/systems-thinking/claim-lab/">Check a transformation claim</a></h3><p>Test a claim about improvement, service redesign, or a workshop. Work through a short case and compare your answer with a counterexample.</p></article><article class="card"><h3><a href="/systems-thinking/practice/">Practise a systems method</a></h3><p>Try a fictional case. Compare your reasoning with the worked example, then try again with changed conditions.</p></article><article class="card"><h3><a href="/entries/">Read the entries and sources</a></h3><p>Read about an idea, method, or practitioner. Check its sources and review status, or <a href="/journeys/">follow a reading journey</a>.</p></article></div></section><!-- /{MARKER} -->'''
    if companion_home:
        cards = cards.replace('</h2>', '</h2>' + companion_home, 1)
    anchor = '<!-- depth_20261029 -->'
    if anchor not in home:
        raise ValueError('Practical-route insertion point is missing')
    home = home.replace(anchor, cards + anchor, 1)
    if 'href="/assets/readable-atlas.css"' not in home:
        home = home.replace('</head>', '<link rel="stylesheet" href="/assets/readable-atlas.css">\n</head>')
    home_path.write_text(home, encoding='utf-8')

    # The atlas keeps its existing interaction and history contract. Add ordinary
    # links to the citable editions; do not replace its stateful share links.
    app_path = DOCS / 'assets/app.js'
    app = app_path.read_text(encoding='utf-8')
    entry_action = '<button id="copyEntryLink">Copy link</button>'
    if 'Read or cite this entry' not in app:
        app = app.replace(entry_action, '${profile ? `<a class="button" href="/entries/${encodeURIComponent(node.id)}/">Read or cite this entry</a>` : \'\'}\n        ' + entry_action, 1)
    journey_action = '<div class="journey-actions">'
    if 'Read the whole journey' not in app:
        app = app.replace(journey_action, journey_action + '\n      <a class="button" href="/journeys/${encodeURIComponent(journey.id)}/">Read the whole journey</a>', 1)
    app = app.replace("titleCase(claim.review_status)", "publicStatusLabel(claim.review_status)")
    if 'research_pass_needs_editor:' not in app:
        app = app.replace("      accepted: 'Accepted in this release',",
                          "      research_pass_needs_editor: 'Awaiting editorial review',\n"
                          "      accepted: 'Accepted in this release',", 1)
    # The same evidence is visible from either endpoint, even for works without an essay.
    if 'syscoi_relationships_47' in data and 'syscoi-passage-link' not in app:
        anchor = "    const source = sourceById.get(evidence.source_id);"
        assert app.count(anchor) == 1
        app = app.replace(anchor, anchor + '''
    const reading = DATA.syscoi_intake?.posts?.find(p => p.source_id === evidence.source_id);
    const passage = evidence.evidence_type === 'located_public_reading' && String(evidence.source_id || '').startsWith('src_syscoi_post_') && evidence.url
      ? `<p class="syscoi-passage-link"><a href="${esc(evidence.url)}">Open the source</a>${reading ? ` · <a href="/library/syscoi/#post-${esc(reading.post_id)}">Read the passage notes</a>` : ''}</p>`
      : '';''', 1)
        locator = "<p><strong>${esc(evidence.locator || 'Evidence record')}</strong></p>"
        assert locator in app
        app = app.replace(locator, locator + '${passage}', 1)
    # Carry the passage-link projection forward when an earlier build installed it.
    app = app.replace("evidence.connection_pass === 'syscoi_relationships_47' && evidence.url", "evidence.evidence_type === 'located_public_reading' && String(evidence.source_id || '').startsWith('src_syscoi_post_') && evidence.url")
    app_path.write_text(app, encoding='utf-8')

    sitemap_path = DOCS / 'sitemap.xml'
    namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    ET.register_namespace('', namespace)
    tree = ET.parse(sitemap_path)
    root = tree.getroot()
    existing_reader_urls = [item.text for item in root.iter('{' + namespace + '}loc')
                            if any((item.text or '').startswith(BASE + prefix)
                                   for prefix in ('/entries/', '/journeys/', '/stewardship/'))]
    if sorted(existing_reader_urls) != sorted(BASE + path for path in urls):
        for item in list(root):
            loc = item.find('{' + namespace + '}loc')
            if loc is not None and any((loc.text or '').startswith(BASE + prefix) for prefix in ('/entries/', '/journeys/', '/stewardship/')):
                root.remove(item)
        for path in urls:
            item = ET.SubElement(root, '{' + namespace + '}url')
            ET.SubElement(item, '{' + namespace + '}loc').text = BASE + path
        ET.indent(tree, space='  ')
        tree.write(sitemap_path, encoding='utf-8', xml_declaration=True)
    # Retire only files previously generated by this script, never an arbitrary
    # directory supplied by an input path. Keep unrelated content untouched.
    for old_route in set(previous_routes) - set(urls):
        match = re.fullmatch(r'/(entries|journeys)/([\w-]+)/', old_route)
        if not match:
            continue
        directory = (DOCS / match[1] / match[2]).resolve()
        if not directory.is_relative_to((DOCS / match[1]).resolve()):
            raise ValueError('Generated route escaped its output directory')
        for name in ('index.html', 'record.json'):
            (directory / name).unlink(missing_ok=True)
        try:
            directory.rmdir()
        except OSError:
            pass
    write('entries/manifest.json', json.dumps({'release': release, 'entry_count': len(profiles), 'journey_count': len(journeys), 'routes': urls}, indent=2) + '\n')
    state_path = ROOT / 'documentation/TANGLE_STATE.md'
    state = state_path.read_text(encoding='utf-8')
    state = re.sub(r'\n<!-- readable-atlas-state -->.*?<!-- /readable-atlas-state -->\n?', '', state, flags=re.S)
    state += f'''\n<!-- readable-atlas-state -->
## Readable atlas editions, introduced 5 November 2026

The maintained public projection generates {len(profiles)} developed entry pages and {len(journeys)} complete reading journeys, each with a stable URL. Entries preserve recorded status, sources, passage locators, claims, and typed connections. Sourced JSON downloads omit evidence excerpts and retain attribution and licence boundaries. Practical home routes, readable indexes, interactive edition links, a stewardship page, and sitemap entries are generated from the same maintained data. These reader projections use graph release {release}; the reader generator introduces no new claims. No independent teaching review or reviewer appointment is implied. The original implementation is recorded in documentation/estate-implementation-20261105.md; later content releases have their own evidence and publication records.
<!-- /readable-atlas-state -->
'''
    state_path.write_text(state, encoding='utf-8')
    print(f'Readable atlas: {len(profiles)} developed entries, {len(journeys)} journeys, sourced JSON, practical home routes, and sitemap.')


if __name__ == '__main__':
    main()
