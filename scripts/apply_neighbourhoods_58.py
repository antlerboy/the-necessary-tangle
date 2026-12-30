#!/usr/bin/env python3
"""Project the public reading packet and the unchanged observations onto release 0.57."""
from neighbourhood_edition import (
    ROOT, DOCS, REVIEW, Edition, apply_edition, run, undo,
    load, link, encoded, fingerprint, post_sid, parse, substantive)

MARK = 'neighbourhoods_58'
RELEASE = '0.58'
DATE = '2026-12-29'
RESEARCH = ROOT / 'sources/neighbourhoods/research-58.json'
MANIFEST = ROOT / 'sources/syscoi/releases/0.58/intake.json'
PACKET = ROOT / 'sources/syscoi/releases/0.58/relationships.json'
PREVIOUS = ROOT / 'sources/syscoi/releases/0.57'
SUMMARY = ('Follow an argument from one entry to the next, compare two neighbourhoods, and check each step against its sources. '
           'The new readings include the Cybernetics Society, SCiO’s SysBoK, rival uses of autopoiesis, two tests for emergence, and a dispute about what Soft Systems Methodology can change.')


def check_history(packet, historical):
    assert packet['legacy_review'] == historical['legacy_review']
    assert {p['post_id'] for e in packet['edges'][len(historical['edges']):] for p in e['passages']} == {29902}


def digest(data):
    body = (ROOT / 'sources/neighbourhoods/reading.html').read_text(encoding='utf-8')
    previous = data[MARK]['original_values']['relational_depth']['by_node']
    depth = data['relational_depth']['by_node']
    newly_linked = sum(not old['visible_connections'] and depth[k]['visible_connections'] > 0
                       for k, old in previous.items())
    added = data[MARK]['added_ids']
    body += ('<h2>What changed in the atlas?</h2>'
             f'<p>This edition adds {len(added["edges"])} candidate statements and {len(added["profiles"])} developed accounts. '
             f'All {newly_linked} entries that lacked a public neighbour now have a sourced connection. The entry for System also gains its first links beyond a catalogue listing. Two earlier catalogue records now open as entries, and the earlier reading on Gaia keeps its original identity. '
             'Six of the statements develop the existing Colorado River reading. The observation, author credit, and original link are unchanged. These readings await editorial review.</p>'
             '<p>' + link('/library/syscoi/#post-29902', 'Colorado River reading') + ' · ' +
             link('/updates/2026-12-29-syscoi-colorado-river/', 'Previous edition 0.57') + '</p>')
    return body


EDITION = Edition(MARK, RELEASE, DATE, RESEARCH, MANIFEST, PACKET, PREVIOUS, SUMMARY, digest, check_history,
                  new_routes=('/neighbourhoods/',),
                  open_records=('comparator_corpus_scio_sysbok', 'comparator_corpus_cybernetics_society_education_package'))


def restore(data):
    return undo(data, EDITION)


def apply_packet(graph, research, packet, manifest):
    return apply_edition(graph, research, packet, manifest, EDITION)


if __name__ == '__main__':
    run(EDITION)
