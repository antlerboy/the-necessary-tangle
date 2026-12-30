"""Build independent, linkable pages using only current public records and the checked directory."""
import hashlib
from html import escape
import json
from urllib.parse import quote

from build_readable_atlas import page

CATEGORIES = ('Housing', 'Poverty', 'Criminal justice', 'Mental health', 'Substance misuse')
DIRECTORY = '/neighbourhoods/societies/'
COUNTING = '/neighbourhoods/counting/'
VARIETY = '/neighbourhoods/variety/'


def directory_data(graph, root):
    marker = graph['neighbourhoods_59']
    research = json.loads((root / marker['source_packet']).read_text(encoding='utf-8'))
    signed = json.dumps(research, ensure_ascii=False, sort_keys=True).encode()
    assert hashlib.sha256(signed).hexdigest() == marker['research_sha256']
    members = research['members']
    assert [m['node_id'] for m in members] == marker['member_ids']
    assert len(set(marker['member_ids'])) == len(members)
    return members


def source_link(sources, key, label, suffix=''):
    source = sources[key]
    assert source['public_link_status'] == 'public_link' and source['url'].startswith('https://'), key
    return '<a href="' + escape(source['url'] + suffix) + '">' + escape(label) + '</a>'


def publication_record(source):
    doi = source.get('doi', '').strip()
    if not doi.startswith('10.') or 'doi.org/' in source['url']:
        return ''
    return ('<br><a class="doi" href="https://doi.org/' + quote(doi, safe="/") +
            '">DOI ' + escape(doi) + '</a>')


def select(name, label, options):
    choices = ''.join(f'<option value="{escape(o)}">{escape(o.capitalize() if name == "status" else o)}</option>'
                      for o in sorted(set(options)))
    return (f'<label>{label}<select name="{name}"><option value="">All</option>{choices}</select></label>')


def directory(members, sources, view):
    nodes = {n['id']: n for n in view['nodes']}
    cards = []
    resources = [r for member in members for r in member['resources']]
    full = sum(m['status'] == 'full' for m in members)
    for m in members:
        key = m['node_id']
        node = nodes[key]
        aliases = ' · '.join([node['label'], *node['aliases']])
        resources_html = ''
        for item in m['resources']:
            source_id = item['source_id']
            resources_html += (
                f'<li data-kind="{escape(item["kind"])}" data-source="{escape(source_id)}">'
                f'<span class="eyebrow">{escape(item["kind"])}</span>'
                f'<h3>{source_link(sources, source_id, item["title"])}</h3>'
                f'<p>{escape(item["description"])}</p>'
                f'<small>{escape(item["locator"])}{publication_record(sources[source_id])}</small></li>')
        cards.append(
            f'<article id="{escape(key)}" data-status="{escape(m["status"])}" data-region="{escape(m["region"])}" '
            f'data-aliases="{escape(aliases)}"><details><summary>'
            f'<span class="member-name">{escape(m["name"])}</span>'
            f'<span class="eyebrow">{escape(m["region"])} · {escape(m["status"])} member</span>'
            f'<span class="question">{escape(m["question"])}</span></summary>'
            f'<p class="actions-row"><a href="/neighbourhoods/?entry={quote(key)}">Explore connections</a>'
            f'<a href="/entries/{quote(key)}/">Read the account</a>'
            f'<a href="?member={quote(key)}#matches" data-focus="{escape(key)}">Link to this organisation</a></p>'
            f'<ul class="resource-list">{resources_html}</ul>'
            f'<p class="actions-row">{source_link(sources, m["source_id"], "IFSR entry")}'
            f'{source_link(sources, m["directory_id"], "Directory page")}</p>'
            '</details></article>')
    return f'''<p class="lead">Find a society, a journal, teaching materials, or a set of proceedings. The questions are ours.</p>
<p>The {source_link(sources, 'src_routes_ifsr_page_1', 'International Federation for Systems Research directory')} listed {full} full and {len(members)-full} affiliate members on 29 December 2026. Regions and membership categories follow that listing. They say nothing about agreement, a joining date, or the quality of a publication.</p>
<form class="filter" id="directory" role="search" hidden>
<label class="terms">Search names, subjects, and resources<input type="search" name="q" placeholder="Try WSR, SCiO, cybernetics, or a title" autocomplete="off"></label>
{select('kind', 'Resource', (r['kind'] for r in resources))}
{select('region', 'Region', (m['region'] for m in members))}
{select('status', 'Membership', (m['status'] for m in members))}
<button>Show matches</button>
</form>
<p class="hint">Choose a name to see its resources. Some links lead to finding aids or publisher records. Access to a full text, course, or event may be restricted.</p>
<div class="pagination" id="matches" tabindex="-1"><h2 aria-live="polite" id="found">{len(members)} organisations · {len(resources)} resources</h2><a href="{DIRECTORY}" id="clear" hidden>Show all</a></div>
<p id="noMatches" hidden>Try a shorter name, a different spelling, or fewer filters.</p>
<div id="societies">{"".join(cards)}</div>
<p><a href="#main">Back to the directory</a> · <a href="/neighbourhoods/?entry=organisation_ifsr">Explore the federation’s connections</a></p>'''


def counting(sources, src):
    options = []
    for i, first in enumerate(CATEGORIES):
        for j, second in enumerate(CATEGORIES[i+1:], i+1):
            options.append(f'<label><input type="checkbox" value="{i}{j}"><span>{first} · {second}</span></label>')
    html = (src / 'counting.html').read_text(encoding='utf-8')
    changes = {
        'pairs': ''.join(options),
        'case': source_link(sources, 'src_scio_grammar_case_multiple_disadvantage', 'Gavin Roberts’s case for SCiO'),
        'figure': source_link(sources, 'src_routes_gavinfig', 'Figure 1', '#page=1'),
        'sets': source_link(sources, 'src_routes_tesler', 'slides 29 and 36', '#page=29'),
        'graphs': source_link(sources, 'src_routes_tesler', 'slide 37', '#page=37'),
    }
    for name, value in changes.items():
        html = html.replace('{{'+name+'}}', value)
    assert '{{' not in html
    return html


def variety(sources, src):
    key = 'src_ashby_intro_cybernetics_1956'
    html = (src / 'variety.html').read_text(encoding='utf-8')
    html = html.replace('{{game}}', source_link(sources, key, 'chapter 11, §§11/5–6', '#page=109'))
    html = html.replace('{{repeated}}', source_link(sources, key, 'the case with repetitions', '#page=111'))
    assert '{{' not in html
    return html


def render(route, title, summary, content, release, out):
    script = route.strip('/').split('/')[-1] + '.js'

    def version(filename):
        return '/neighbourhoods/' + filename + '?v=' + hashlib.sha256((out / filename).read_bytes()).hexdigest()[:12]

    html = page(title, summary, route, content, release)
    start = html.index('<nav aria-label="Main navigation">')
    end = html.index('</nav>', start)
    html = (html[:start] + '<nav aria-label="Main navigation"><a href="/neighbourhoods/">Neighbourhoods</a>'
            f'<a href="{DIRECTORY}">Societies</a><a href="{COUNTING}">Count links</a>'
            '<a href="{VARIETY}">Test variety</a><a href="/entries/">Entries</a><a href="/library/">Sources</a>' + html[end:])
    html = html.replace('<body class="readable-atlas">', '<body class="readable-atlas neighbourhoods supplement">')
    return html.replace('</head>', f'<link rel="stylesheet" href="{version("reader.css")}">'
                        f'<script defer src="{version(script)}"></script></head>')


def pages(graph, view, src, out):
    sources = {s['id']: s for s in graph['sources']}
    members = directory_data(graph, src.parents[1])
    return {
        DIRECTORY: render(DIRECTORY, 'Systems organisations and their resources',
                          'Search the members of the International Federation for Systems Research and find their publications, meetings, and teaching materials.',
                          directory(members, sources, view), view['release'], out),
        COUNTING: render(COUNTING, 'What did we count?',
                         'Five categories give ten pairs, 26 possible overlaps, and 1,024 possible networks. Try drawing the links.',
                         counting(sources, src), view['release'], out),
        VARIETY: render(VARIETY, 'Can you hold the pointer at north?',
                        'Try every rule in a four-direction example of regulation. Change the readings, actions, or effect of the gust.',
                        variety(sources, src), view['release'], out)
    }
