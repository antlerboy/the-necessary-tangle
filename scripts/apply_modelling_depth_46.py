#!/usr/bin/env python3
"""Apply a reversible, source-scoped sixteen-profile research release."""
import argparse
import copy
import hashlib
import json
import re
import shutil
import subprocess
import sys
from html import escape
from pathlib import Path

from apply_iteration_17 import enc, parse, edge_record, merge_encoded
from apply_iteration_09 import graph_metrics
from apply_relational_depth_16 import calculate_relational_depth, write_relational_document
from apply_overnight_review import quality_result
from refresh_graph_snapshot import calculate, write
from build_readable_atlas import main as readable, page
from build_public_knowledge import main as knowledge
from apply_first_pass_depth_44 import replace_marked
from version_history import build as history

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
SOURCE = ROOT / 'sources/modelling-depth-46'
PACKET = SOURCE / 'packet.json'
MARK = 'modelling_depth_46'
RELEASE = '0.46'
DATE = '2026-12-02'
ROWS = [('nodes', 'id'), ('profiles', 'node_id'), ('sources', 'id'),
        ('evidence', 'id'), ('edges', 'id'), ('journeys', 'id')]
LISTS = {'key_distinctions', 'historical_lineage', 'logical_antecedents',
         'dependent_subsequents', 'practice_connections', 'espoused_lineages',
         'observed_clusters', 'common_misreadings', 'open_checks',
         'source_ids', 'evidence_ids', 'creators'}
VALUES = ['meta', 'relational_depth', 'graph_snapshot', 'ai_observations',
          'feedback_observations_overlay']


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def encoded(row):
    return {key: enc(value) if key in LISTS and isinstance(value, list) else copy.deepcopy(value)
            for key, value in row.items()}


def restore(data):
    previous = data.pop(MARK, None)
    if not previous:
        return data
    for key, field in ROWS:
        originals = {row[field]: row for row in previous['originals'][key]}
        added = set(previous['added_ids'][key])
        data[key] = [copy.deepcopy(originals.get(row[field], row))
                     for row in data[key] if row[field] not in added]
    for key in VALUES:
        if key in previous['original_values']:
            data[key] = copy.deepcopy(previous['original_values'][key])
        else:
            data.pop(key, None)
    assert fingerprint(data) == previous['baseline_sha256'], '0.46 reversal drift'
    return data


def apply_packet(data, packet):
    data = restore(copy.deepcopy(data))
    baseline = copy.deepcopy(data)
    assert data['meta']['release'] == '0.45', 'This bounded packet follows the checked 0.45 graph'
    assert len(packet['cohort']) == len(set(packet['cohort'])) == len(packet['entries']) == 16
    assert set(packet['cohort']) == {row['node_id'] for row in packet['entries']}
    index = {key: {row[field]: row for row in data[key]} for key, field in ROWS}
    assert not set(packet['cohort']) & index['profiles'].keys(), 'The measured depth cohort changed'

    def add(key, row, field='id'):
        assert row[field] not in index[key], 'Unexpected existing identity: ' + row[field]
        data[key].append(row)
        index[key][row[field]] = row

    for source in packet['sources']:
        add('sources', encoded(source))
    for patch in packet['source_updates']:
        source = index['sources'][patch['id']]
        source.update(copy.deepcopy(patch))
    for evidence in packet['evidence']:
        add('evidence', copy.deepcopy(evidence))
    for entry in packet['entries']:
        nid = entry['node_id']
        node = index['nodes'][nid]
        assert node.get('public_visibility') == 'public' and node.get('canonical_id', nid) == nid
        assert nid not in data.get('canonical_redirects', {}), 'Alias in finite depth cohort'
        profile = encoded(entry['profile'])
        add('profiles', profile, 'node_id')
        # Catalogue acceptance and identity remain distinct from the new account's pending review.
        node.update(entry['node_patch'])
        node['canonical_definition'] = profile['canonical_definition']
        merge_encoded(node, 'source_ids', parse(profile['source_ids']))
        node['public_source_count'] = sum(index['sources'][sid].get('public_link_status') == 'public_link'
                                          for sid in parse(node['source_ids']) if sid in index['sources'])
        node['no_public_link_count'] = sum(index['sources'][sid].get('public_link_status') == 'no_public_link'
                                          for sid in parse(node['source_ids']) if sid in index['sources'])
    relation_types = {row['relation_type']: row for row in data['relation_types']}
    for proposed in packet['edges']:
        incoming = encoded({key: value for key, value in proposed.items() if key != 'action'})
        assert incoming['source'] != incoming['target']
        assert incoming['source'] in index['nodes'] and incoming['target'] in index['nodes']
        assert incoming['directed'] == relation_types[incoming['relation_type']]['directed']
        if proposed['action'] == 'update':
            prior = index['edges'][proposed['id']]
            assert not prior.get('reviewed_by') and not prior.get('reviewed_at'), 'Named review requires separate treatment'
            for field in ['source_ids', 'evidence_ids']:
                incoming[field] = enc(list(dict.fromkeys([*parse(prior.get(field)), *parse(incoming[field])])))
            prior.update(incoming)
        else:
            row = edge_record(incoming['id'], incoming['source'], incoming['target'],
                              incoming['relation_type'], incoming['relation_family'], incoming['plain_phrase'],
                              parse(incoming['source_ids']), incoming['source_locator'], incoming['scope_conditions'],
                              status='candidate', mode=incoming['assertion_mode'], confidence='not quantified',
                              review_label=incoming['public_review_label'])
            row.update(incoming)
            add('edges', row)
    for journey in packet['journeys']:
        add('journeys', encoded(journey))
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
        release_note='Sixteen existing entries developed, sixteen scoped connections added, eleven provisional crosswalks tightened, and three question-led journeys; curatorial review remains open.',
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
    for key, field in ROWS:
        before = {row[field]: row for row in baseline[key]}
        now = {row[field]: row for row in data[key]}
        assert set(before) <= set(now), 'Historical identities must not be deleted'
        originals[key] = [row for row in baseline[key] if row != now[row[field]]]
        added_ids[key] = [row[field] for row in data[key] if row[field] not in before]
    data[MARK] = dict(date=DATE, cohort=packet['cohort'], originals=originals, added_ids=added_ids,
                     original_values={key: baseline[key] for key in VALUES if key in baseline},
                     baseline_sha256=fingerprint(baseline),
                     counts={key: len(ids) for key, ids in added_ids.items()},
                     revised_edges=[e['id'] for e in packet['edges'] if e['action'] == 'update'],
                     source_packet='sources/modelling-depth-46/packet.json',
                     human_editorial_acceptance_changed=False)
    return data


def link(href, label):
    return '<a href="' + escape(href, quote=True) + '">' + escape(label) + '</a>'


def reader(data, packet):
    route = packet['route']
    destination = DOCS / route.strip('/')
    destination.mkdir(parents=True, exist_ok=True)
    for name in ['loop-model.js', 'loop-reader.js', 'reader.css']:
        shutil.copyfile(SOURCE / name, destination / name)
    shutil.copyfile(PACKET, destination / 'research-packet.json')
    shutil.copyfile(SOURCE / 'source-checks.json', destination / 'source-checks.json')
    body = '<p class="lead">Choose a representation by the question it can answer, the assumptions it needs, and the evidence that could change your mind.</p>'
    body += '<nav class="question-links" aria-label="Reading sections">' + ' · '.join(link('#' + ident, label) for ident, label in [('case', 'The repairs case'), ('choose', 'Choose a model'), ('experiment', 'Try the loop'), ('journeys', 'Three reading routes'), ('sources', 'Sources and limits')]) + '</nav>'
    body += '<section id="case"><h2>The repairs queue</h2><p><strong>Fictional teaching case.</strong> ' + escape(packet['teaching_case']['text']) + '</p><p>Begin by writing the decision, time horizon, and evidence you need. The examples below offer questions for investigation; they report no client findings or measured service improvements.</p></section>'
    body += '<section id="choose"><h2>Choose by the question</h2><p>A model can explain, guide observation, test an assumption, or compare options without forecasting an exact event. The four choices below retain different distinctions. They can be compared or combined when the question warrants it.</p><table class="model-choice"><caption>Four representations of the fictional repairs case</caption><thead><tr><th scope="col">Question</th><th scope="col">Representation</th><th scope="col">Evidence needed</th><th scope="col">What it does not establish</th></tr></thead><tbody>'
    choices = [
        ('What responses follow defined actions?', 'concept_black_box', 'Black-box inquiry', 'An ordered protocol of inputs, conditions, and responses.', 'Every internal cause, unobserved consequence, or response to an untested input.'),
        ('How does waiting work accumulate?', 'method_or_methodology_system_dynamics', 'System Dynamics', 'Stocks, rates, relevant feedback and delays, and a pattern to explain.', 'That the chosen purpose is legitimate or a simulated policy will work in practice.'),
        ('Which differences and local interactions matter?', 'method_or_methodology_agent_based_modelling', 'Agent-based modelling', 'Defensible agent states, rules, environment, and evidence to compare rival accounts.', 'That one generated macro-pattern identifies its unique real cause.'),
        ('Which handovers and paths are present?', 'concept_networks', 'Network representation', 'Defined entities, tie meanings, direction, boundary, and time period.', 'How work or information actually moves without a suitable process account.')]
    for question, ident, label, evidence, limit in choices:
        body += '<tr><th scope="row">' + escape(question) + '</th>'
        for heading, text in [('Representation', link('/entries/' + ident + '/', label)), ('Evidence needed', escape(evidence)), ('Limit', escape(limit))]:
            body += '<td><span class="cell-label" aria-hidden="true">' + heading + '</span>' + text + '</td>'
        body += '</tr>'
    body += '</tbody></table><p>For each choice, use the ' + link('/entries/concept_uncertainty/', 'uncertainty profile') + ' to separate a doubtful quantity, a doubtful mechanism, and a disagreement about success. Ask which could reverse the decision.</p></section>'
    body += (SOURCE / 'experiment.html').read_text(encoding='utf-8')
    body += '<section id="journeys"><h2>Three reading routes</h2><p>These are editorial teaching sequences. Reading order does not assert historical influence or a necessary logical dependency.</p><div class="journey-cards">'
    for journey in packet['journeys']:
        body += '<article><h3>' + link('/journeys/' + journey['id'] + '/', journey['title']) + '</h3><p>' + escape(journey['summary']) + '</p></article>'
    body += '</div><h3>Developed entries</h3><ul class="profile-links">' + ''.join('<li>' + link('/entries/' + e['node_id'] + '/', e['profile']['title']) + '</li>' for e in packet['entries']) + '</ul></section>'
    body += '<section id="sources"><h2>Sources, assertions, and limits</h2><p>The profiles distinguish source exposition from original practical applications. The finite model extends an example from Ashby; its derivation is shown, and its numbers describe no service. Comparisons between methods and the three reading routes are editorial. New accounts and connections await curatorial review; independent teaching review is not recorded.</p>'
    for check in packet['source_checks']:
        body += '<details class="source-detail"><summary>' + escape(check['title']) + '</summary><p>' + link(check['canonical_url'], 'Source record')
        if check['reading_url'] != check['canonical_url']:
            body += ' · ' + link(check['reading_url'], 'Public copy used for reading')
        body += '</p><p><strong>Read:</strong> ' + escape(check['reading_scope']) + '</p><p><strong>Limit:</strong> ' + escape(check['limits']) + '</p></details>'
    body += '<p>Source rights remain with their owners. The atlas links to the works and supplies original paraphrases, rather than republishing their full text or figures. ' + link('source-checks.json', 'Download reading scopes and source checks (JSON)') + ' · ' + link('research-packet.json', 'Download the original accounts and located assertions (JSON)') + '.</p><p>Continue with ' + link('/reading/whose-change-whose-evidence/', 'Whose change, whose evidence?') + ', the existing six-reading guide, or ' + link('/systems-thinking/practice/', 'the practice labs') + '.</p></section>'
    text = page(packet['title'], 'Choose models, inspect assumptions, and test a finite feedback example.', route, body, RELEASE)
    text = text.replace('</head>', '<link rel="stylesheet" href="' + route + 'reader.css"><script defer src="' + route + 'loop-model.js"></script><script defer src="' + route + 'loop-reader.js"></script></head>', 1)
    (destination / 'index.html').write_text(text, encoding='utf-8')


def release_outputs(data, packet):
    summary = ('A council’s repair queue is growing and more people are ringing. Would you take on more call handlers? '
               'The fictional case lets you try four ways of investigating the same decision. '
               'This edition adds 16 profiles, 16 connections, three reading routes, and a feedback experiment. '
               'Eleven provisional links have been revised. Editorial review is still open.')
    edition = dict(reader_release=RELEASE, graph_release=RELEASE, date=DATE, title=packet['title'],
                   reading_url=packet['route'], release_url=packet['release_route'], summary=summary)
    (DOCS / 'reader-edition.json').write_text(json.dumps(edition, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    update = DOCS / packet['release_route'].strip('/')
    update.mkdir(parents=True, exist_ok=True)
    body = (
        '<p>Release 0.46 · 2 December 2026</p><p>' + escape(summary) + '</p><p>'
        + link(packet['route'], packet['title']) + '</p>'
        '<h2>What changed</h2>'
        '<p>One question in this edition is whether a small difference at the start can grow over time. '
        'An earlier entry implied that this always required non-linearity. Try changing the two multipliers in the '
        + link(packet['route'] + '#experiment', 'feedback experiment') + ' to see how a linear system can amplify a difference.</p>'
        '<p>The 16 profiles cover modelling, black boxes, uncertainty, randomness, predictability, nonlinear dynamics, networks, '
        'the relationship between parts and wholes, System Dynamics, and agent-based modelling. '
        'The atlas still has 1,290 entries. Of these, 439 now have profiles and 851 await one. There are 33 reading routes.</p>'
        '<h2>What the sources support</h2>'
        '<p>The ' + link(packet['route'] + '#sources', 'source notes') + ' tell you which parts of 11 works were used. '
        'The atlas adds six source records and 29 records showing where evidence or calculations came from. '
        'The reading of Lorenz used selected pages of the MIT scan. The calculations and proofs were not independently reproduced. '
        'The Bertalanffy text is a selection, and the Walker copy uses page numbers from the proofs. '
        'The guide attributes the case for using System Dynamics to Forrester.</p>'
        '<p>The ' + link('/reading/whose-change-whose-evidence/', 'six-reading guide') + ' remains at edition 1.0. '
        'It first appeared with release 0.45, when 67 of 73 accounts were still to be written.</p>'
    )
    (update / 'index.html').write_text(page(packet['title'], summary, packet['release_route'], body, RELEASE), encoding='utf-8')
    for filename, anchor, block in [
        ('README.md', '# The Necessary Tangle\n', 'Current research and reader release **0.46, 2 December 2026**. [Can this model answer that question?](https://transduction.systems' + packet['route'] + '). ' + summary),
        ('documentation/TANGLE_STATE.md', '# Current Tangle state\n', '## Current research and reader edition 0.46\n\n' + summary + '\n\nThe source packet is sources/modelling-depth-46/. Canonical IDs, prior intake, historical editions, source-owner approvals, and adventure mechanics are preserved. The change-making guide remains edition 1.0; its initial queue had 67 accounts, and the current reading register records later progress. Publication and live verification are separate evidence.'),
        ('docs/updates/index.html', '<main>\n', '<section><h2>' + link(packet['release_route'], 'Release 0.46 · ' + packet['title']) + '</h2><p>' + escape(summary) + '</p></section>')]:
        replace_marked(ROOT / filename, block, anchor, marker=MARK)
    next_work = ('## Current packet: models, assumptions, and decisions 0.46\n\n' + summary + '\n\nThe bounded sixteen-profile implementation is complete when its validation gates pass. Publication identity and live readback are recorded separately, not inferred from generated files. All broader corpus research, 851 remaining profile gaps, the remaining change-making accounts, fuller primary readings, and independent teaching review remain open. No further profile expansion is authorised by this finite packet.\n')
    replace_marked(ROOT / 'documentation/NEXT_WORK.md', next_work, '# Next work\n', marker=MARK)
    for filename in ['README.md', 'documentation/TANGLE_STATE.md', 'documentation/NEXT_WORK.md']:
        file = ROOT / filename
        text = file.read_text(encoding='utf-8')
        text = re.sub(r'(<!-- biographies_107_45 -->.*?)(<!-- /biographies_107_45 -->)', lambda m: m[1].replace('Current research and reader', 'Previous research and reader').replace('Current authorised packet:', 'Previous packet:') + m[2], text, flags=re.S)
        file.write_text(text, encoding='utf-8')
    home = DOCS / 'index.html'
    card = '<section class="resource-pathways" id="modelsDecisions"><h2>' + link(packet['route'], packet['title']) + '</h2><p>More people are ringing about repairs. Would hiring more call handlers shorten the wait for a repair?</p></section>'
    replace_marked(home, card, '<!-- readable-atlas-20261105 -->', before=True, marker=MARK)
    text = home.read_text(encoding='utf-8')
    # The October history panel predates the version index. Link to the maintained lists.
    text = re.sub(r'<a href="/updates/[^"]+">Latest update and remaining work</a>',
                  link('/versions/', 'Version history') + ' · ' + link('/library/syscoi/', 'New reading from SysCoI'),
                  text, count=1)
    text = text.replace('Chosen Path, SysCoi,', 'Chosen Path, SysCoI,')
    text = re.sub(r'<a id="releaseBadge"[^>]*>Release [^<]+</a>', '<a id="releaseBadge" data-reader-release="0.46" href="/versions/" aria-label="Version history, current release 0.46">Release 0.46</a>', text, count=1)
    text = re.sub(r'assets/public-data.js\?v=[^"\s]+', 'assets/public-data.js?v=0.46-models-20261202', text)
    aggregate = data['relational_depth']['aggregate']
    measures = [(data['meta']['public_entry_count'], 'readable public entries'), (aggregate['reader_connected_entries'], 'with reader connections'),
                (aggregate['connection_bands'].get('rich', 0) + aggregate['connection_bands'].get('developing', 0), 'developing or rich'), (aggregate['reader_statements'], 'reader relationship statements')]
    pattern = r'<div class="metrics" id="homeMetrics"[^>]*>(?:\s*<div class="metric">.*?</div>){4}\s*</div>'
    assert re.search(pattern, text, re.S), 'Homepage metric contract changed'
    cells = ''.join('<div class="metric"><strong>' + str(n) + '</strong><span>' + label + '</span></div>' for n, label in measures)
    home.write_text(re.sub(pattern, '<div class="metrics" id="homeMetrics" aria-label="Atlas counts">' + cells + '</div>', text, count=1, flags=re.S), encoding='utf-8')
    changelog = ROOT / 'CHANGELOG.md'
    text = changelog.read_text(encoding='utf-8')
    if not re.search(r'^## 0\.46 [–—] ', text, re.M):
        text = text.replace('# Changelog\n', '# Changelog\n\n## 0.46 – 2 December 2026\n\n' + summary + '\n', 1)
    changelog.write_text(text, encoding='utf-8')
    citation = ROOT / 'CITATION.cff'
    text = re.sub(r'^version:.*$', "version: '0.46'", citation.read_text(encoding='utf-8'), flags=re.M)
    citation.write_text(re.sub(r'^date-released:.*$', "date-released: '2026-12-02'", text, flags=re.M), encoding='utf-8')
    sitemap = DOCS / 'sitemap.xml'
    text = sitemap.read_text(encoding='utf-8')
    for route in [packet['route'], packet['release_route']]:
        if 'https://transduction.systems' + route not in text:
            text = text.replace('</urlset>', '<url><loc>https://transduction.systems' + route + '</loc><lastmod>' + DATE + '</lastmod></url></urlset>')
    sitemap.write_text(text, encoding='utf-8')
    history(ROOT, RELEASE)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reverse', action='store_true')
    args = parser.parse_args()
    data = load(ROOT / 'data/public-data.json')
    if args.reverse:
        if MARK in data:
            write(restore(data))
        for filename in ['README.md', 'documentation/TANGLE_STATE.md', 'documentation/NEXT_WORK.md', 'docs/index.html', 'docs/updates/index.html']:
            replace_marked(ROOT / filename, marker=MARK)
        # Remove only this generator's known output files before historical gates.
        packet = load(PACKET)
        for route, names in [(packet['route'], ['index.html', 'loop-model.js', 'loop-reader.js', 'reader.css', 'research-packet.json', 'source-checks.json']),
                             (packet['release_route'], ['index.html'])]:
            directory = (DOCS / route.strip('/')).resolve()
            assert directory.is_relative_to(DOCS.resolve())
            for name in names:
                (directory / name).unlink(missing_ok=True)
            if directory.exists() and not any(directory.iterdir()):
                directory.rmdir()
        sitemap = DOCS / 'sitemap.xml'
        text = sitemap.read_text(encoding='utf-8')
        for route in [packet['route'], packet['release_route']]:
            text = re.sub(r'<url>\s*<loc>' + re.escape('https://transduction.systems' + route) + r'</loc>.*?</url>', '', text, flags=re.S)
        sitemap.write_text(text, encoding='utf-8')
        return
    packet = load(PACKET)
    data = apply_packet(data, packet)
    write(data)
    subprocess.run([sys.executable, str(ROOT / 'scripts/reconcile_feedback_observations.py'), '--as-of', DATE], check=True)
    data = load(ROOT / 'data/public-data.json')
    quality = quality_result(data)
    quality.update(release=RELEASE, generated=DATE)
    for key in ['adversarial_review', 'doncaster_lineage_review']:
        quality[key] = data[key]
    for filename in ['data/relationship-quality.json', 'docs/assets/relationship-quality.json']:
        (ROOT / filename).write_text(json.dumps(quality, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    write_relational_document(data)
    readable()
    knowledge()
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_dependency_reader.py')], check=True)
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_adventure_42.py'), '--atlas-only'], check=True)
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_change_readings.py')], check=True)
    reader(data, packet)
    release_outputs(data, packet)
    print('0.46 source-scoped profiles applied:', json.dumps(data[MARK]['counts'], sort_keys=True))


if __name__ == '__main__':
    main()
