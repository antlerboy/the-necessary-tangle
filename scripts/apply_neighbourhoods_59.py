#!/usr/bin/env python3
"""Build the reading routes, federation directory, and counting example after 0.58."""
from neighbourhood_edition import (
    ROOT, DOCS, REVIEW, Edition, apply_edition, run, undo,
    load, link, encoded, fingerprint, post_sid, parse, substantive)

MARK = 'neighbourhoods_59'
RELEASE = '0.59'
DATE = '2026-12-30'
RESEARCH = ROOT / 'sources/neighbourhoods/research-59.json'
MANIFEST = ROOT / 'sources/syscoi/releases/0.59/intake.json'
PACKET = ROOT / 'sources/syscoi/releases/0.59/relationships.json'
PREVIOUS = ROOT / 'sources/syscoi/releases/0.58'
SUMMARY = ('Which part of a repair has finished when the job is marked complete? Follow that question from Tees Valley to '
           'Wales and Chile. Compare paths through the evidence, try counting the links between five categories, '
           'and find the work of 51 systems organisations.')


def check_history(packet, historical):
    before, after = historical['legacy_review'], packet['legacy_review']
    assert before[:-1] == after[:-1] and before[-1]['post_id'] == 29134
    assert before[-1]['pending'] and after[-1]['reading_route'] == 'e59_fed_route'
    assert {k: v for k, v in before[-1].items() if k != 'pending'} == {
        k: v for k, v in after[-1].items() if k not in ('reading_route', 'note')}


def digest(data):
    previous = data[MARK]['original_values']['relational_depth']['by_node']
    depth = data['relational_depth']['by_node']
    newly_linked = sum(not old['semantic_connections'] and depth[k]['semantic_connections'] > 0
                       for k, old in previous.items())
    added = data[MARK]['added_ids']
    register = data['syscoi_intake']
    further = register['graph_edges_added'] - data[MARK]['original_values']['syscoi_intake']['graph_edges_added']
    members = len(data[MARK]['member_ids'])
    membership = sum(e['relation_type'] == 'member_of' and e.get('connection_pass') == MARK for e in data['edges'])
    body = (ROOT / 'sources/neighbourhoods/reading-59.html').read_text(encoding='utf-8')
    return body + (
        '<h2>What changed in the atlas?</h2>'
        f'<p>Of the entries that previously had only catalogue or similar links, {newly_linked} now have a '
        f'connection about their subject. {data["meta"]["semantic_gap_entry_count"]} still lack one. '
        f'This edition adds {len(added["nodes"])} entries and develops {len(added["profiles"]) - len(added["nodes"])} '
        f'existing entries. Its {len(added["edges"]):,} new statements include {membership} membership records '
        f'for the directory of {members} organisations and {further} further readings of '
        f'{len(register["audit"]["further_connections"])} items in the SysCoI register. '
        'The original observations are unchanged. '
        'The readings and the connections await editorial review.</p>'
        '<p>' + link('/library/syscoi/', 'Browse the register') + ' · ' +
        link(data[MARK]['original_values']['meta']['release_digest_url'].removeprefix('https://transduction.systems'),
             'Previous edition 0.58') + '</p>')


EDITION = Edition(MARK, RELEASE, DATE, RESEARCH, MANIFEST, PACKET, PREVIOUS, SUMMARY, digest, check_history,
                  new_routes=('/neighbourhoods/societies/', '/neighbourhoods/counting/', '/neighbourhoods/variety/'),
                  preserve_catalogue=True)


def restore(data):
    return undo(data, EDITION)


def apply_packet(graph, research, packet, manifest):
    return apply_edition(graph, research, packet, manifest, EDITION)


if __name__ == '__main__':
    run(EDITION)
