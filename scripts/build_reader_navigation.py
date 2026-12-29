"""Compose the reader interface once, after all historical release projections."""
from pathlib import Path
from html import unescape
from html.parser import HTMLParser
import re
import hashlib
import sys

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
SRC = ROOT / 'sources/reader-navigation'
INDEX = DOCS / 'index.html'
PREVIOUS = ROOT / 'validation/navigation-input.html'
PREVIOUS_APP = ROOT / 'validation/navigation-input.js'
APP = DOCS / 'assets/app.js'
MARK = '<!-- atlas navigation -->'
MAP = '#view=map&focus=person_w_ross_ashby&depth=1&layer=substantive&display=graph'
TOPICS = {
    'ideas': 'Ideas and arguments',
    'change': 'Methods and change',
    'people': 'People and traditions',
    'collections': 'Books, papers, and archives',
    'starts': 'Introductions and examples',
    'community': 'Communities and the project',
}


def match(pattern, text):
    found = re.search(pattern, text, re.S)
    if not found:
        raise ValueError('Reader input changed: ' + pattern)
    return found[0]


def replace(text, original, replacement):
    if original not in text:
        raise ValueError('Reader input changed: ' + original[:90])
    return text.replace(original, replacement, 1)


class Sections(HTMLParser):
    """Keep complete blocks, including nested sections, without rewriting their links."""
    def __init__(self, text):
        super().__init__()
        self.text, self.blocks, self.depth, self.end = text, [], 0, 0
        self.lines = [0]
        for newline in re.finditer('\n', text):
            self.lines.append(newline.end())
        self.feed(text)
        assert self.depth == 0
        self.append(text[self.end:])

    def position(self):
        row, col = self.getpos()
        return self.lines[row - 1] + col

    def append(self, html):
        if re.sub(r'<!--.*?-->', '', html, flags=re.S).strip():
            self.blocks.append(html)

    def handle_starttag(self, tag, attrs):
        if tag == 'section':
            if not self.depth:
                self.start = self.position()
                self.append(self.text[self.end:self.start])
            self.depth += 1

    def handle_endtag(self, tag):
        if tag == 'section':
            self.depth -= 1
            if not self.depth:
                self.end = self.position() + len('</section>')
                self.append(self.text[self.start:self.end])


def topic(block):
    if any(s in block for s in ['resourcePathwaysTitle', 'author-strip']):
        return 'community'
    if any(s in block for s in ['adventure-42', 'startSmallTitle', 'homeJourneys', 'homeEntries',
                                'sixSystemsTitle', 'quickLinks', 'systems-thinking/">An introduction']):
        return 'starts'
    if any(s in block for s in ['practical-routes', 'systemsPracticeCallout', 'making-things-change',
                                'models-and-decisions', 'conditions-for-action', 'change-making']):
        return 'change'
    if any(s in block for s in ['saidToSomeoneCallout', 'earlyCyberneticsCallout', 'cyberneticReadings',
                                'biographies', 'dependencies/', 'people-and-']):
        return 'people'
    if any(s in block for s in ['isssWikiGuide', 'library-source-route', 'syscoi', 'first-pass-depth',
                                'knowledge-and-worldviews', 'sysprac26', 'library/']):
        return 'collections'
    return 'ideas'


def navigation(nav):
    main, secondary = {}, []
    for a in re.findall(r'<a\b.*?</a>', nav, re.S):
        key = re.search(r'data-view="([^"]+)"', a)
        view = key[1] if key else ''
        if view in ['home', 'browse', 'map']:
            main[view] = a
        else:
            secondary.append(a.replace('Guided journeys', 'Guided reading'))
    return ('<nav class="main-nav" aria-label="Main navigation">' + main['home']
            + main['browse'].replace('Explore', 'Browse')
            + re.sub(r'href="[^"]+"', 'href="' + MAP + '"', main['map'])
            + '<a href="#view=reading" data-view="reading">Reading</a>'
            + '<details id="otherRoutes"><summary>More</summary><div><a href="/neighbourhoods/">Neighbourhoods</a>' + ''.join(secondary)
            + '<a href="/prior-maps/">Earlier maps</a><a href="https://github.com/antlerboy/the-necessary-tangle">Project on GitHub</a>'
            + '</div></details></nav>')


def compose(html):
    nav = match(r'<nav class="main-nav".*?</nav>', html)
    html = replace(html, nav, navigation(nav))
    # Some projections appended collections after every view, even on the map.
    boundary = html.index('<section id="view-ai-observations"')
    end = html.rindex('</section>', boundary, html.index('<!-- library-26 -->', boundary)) + len('</section>')
    after = html[end:html.index('</main>', end)]
    html = html[:end] + html[html.index('</main>', end):]
    start = html.index('<section id="view-home"')
    end = html.index('<section id="view-browse"', start)
    old = html[start:end]
    opening = match(r'<!-- reader-opening -->.*?<!-- /reader-opening -->', old)
    search = match(r'<div class="smart-search large".*?role="listbox" hidden></div>\s*</div>', opening)
    metrics = match(r'<div class="metrics" id="homeMetrics".*?</div>\s*</div>', opening)
    random = match(r'<a [^>]*id="surpriseMeHero".*?</a>', opening)
    home = (SRC / 'opening.html').read_text().replace('{{map}}', MAP)
    home = home.replace('{{metrics}}', metrics).replace('{{search}}', search).replace('{{random}}', random.replace('Open a random entry', 'Surprise me'))
    rest = old[old.index('>', old.index('<section')) + 1:old.rindex('</section>')].replace(opening, '')
    groups = {key: [] for key in TOPICS}
    example = match(r'<article [^>]*alarm-feature.*?</article>', opening)
    groups['starts'].append('<section>' + match(r'<p class="start-here-link".*?</p>', opening) +
                            '<div class="quick-links" id="quickLinks"></div></section>')
    groups['starts'].append(example.replace('hero-copy alarm-feature', 'museum-reading').replace('h1', 'h2'))
    groups['community'].append('<p><a href="/canon-and-lineage/">Who gets included in the atlas?</a></p>')
    for block in Sections(rest + after).blocks:
        groups[topic(block)].append(block)
    topics, shelves = [], []
    for key, label in TOPICS.items():
        assert groups[key], key
        topics.append(f'<a href="#view=reading&amp;topic={key}" data-topic="{key}">{label}</a>')
        shelves.append(f'<div data-shelf="{key}" aria-label="{label}">' + '\n'.join(groups[key]) + '</div>')
    reading = (SRC / 'reading.html').read_text().replace('{{topics}}', ''.join(topics)).replace('{{shelves}}', '\n'.join(shelves))
    html = html[:start] + home + reading + html[end:]
    footer = match(r'<footer class="site-footer".*?</footer>', html)
    html = replace(html, footer, '''<footer class="site-footer"><span>The Necessary Tangle</span><div>
<a href="#view=about">About the atlas</a><a href="#view=contribute">Suggest a correction</a></div></footer>''')
    html = html.replace('<option value="1">Immediate connections', '<option value="1" selected>Direct connections').replace('value="all" selected>Full public overview', 'value="all">Full public overview')
    header = match(r'<section id="view-map"[^>]*>\s*<header.*?</header>', html)
    html = replace(html, header, '''<section id="view-map" class="view map-view">
      <header class="page-head"><h1>Map</h1><p id="mapGuide">Choose a name to follow it. Select a line to read the claim and check its sources.</p></header>''')
    html = replace(html, '<svg id="graphSvg"', '<div id="directMap"></div><svg id="graphSvg"')
    html = replace(html, '<aside id="mapInspector"', '<aside tabindex="-1" id="mapInspector"')
    html = replace(html, 'id="mapSearch"', 'id="mapSearch" type="search"')
    html = replace(html, 'class="map-controls">', 'class="map-controls"><div id="mapBasics"></div>')
    html = replace(html, '</head>', MARK + '<link rel="stylesheet" href="/assets/reader-navigation.css?v=' + digest(DOCS / 'assets/reader-navigation.css') + '">' + '''
<noscript><style>#view-reading{display:block}.subjects,.main-nav,.smart-search,.entry-shortcuts,.next-reading{display:none!important}</style></noscript>
</head>''')
    html = re.sub(r'assets/app.js\?v=[^"]+', 'assets/app.js?v=' + digest(DOCS / 'assets/app.js'), html)
    # Every earlier destination must remain reachable, including the old full-map link.
    def links(s):
        return {unescape(x) for x in re.findall(r'<a\s[^>]*?href="([^"]+)"', s)}
    missing = links(nav + old + after + footer) - links(html)
    assert not missing, ('Missing routes', missing)
    assert html.count('id="homeMetrics"') == 1 and html.count('id="heroSearch"') == 1
    print('Reader navigation:', len(links(nav + old + after + footer)), 'original destinations retained,', len(links(home)), 'in the opening')
    return html


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:12]


def reader_app(js):
    js = replace(js, '  function initMapInteraction() {', (SRC / 'navigation.js').read_text() + '\n  function initMapInteraction() {')
    js = replace(js, '    initMapInteraction();', '    initNavigation();\n    initMapInteraction();')
    js = js.replace("['home', 'browse', 'journeys', 'map', 'ask'", "['home', 'reading', 'browse', 'journeys', 'map', 'ask'")
    js = replace(js, "    if (safe === 'browse') renderBrowse();", """    if (safe === 'reading') showTopic();
    if (safe === 'browse') renderBrowse();""")
    js = replace(js, "    bindCards($('view-home'));", "    bindCards($('view-home'));\n    bindCards($('view-reading'));")
    js = replace(js, "    if (safe === 'map') renderMap({ fit: true });", "    if (safe === 'map' && push) renderMap({ fit: true });")
    js = replace(js, "const depth = sp.get('depth');", "const depth = sp.get('depth') || '1';")
    js = replace(js, "    const ids = graphSelection();", """    mapLayout();
    const ids = graphSelection();""")
    js = replace(js, "      $('mapInspector').innerHTML = html;", "      $('mapInspector').innerHTML = html;\n      showEvidence();")
    js = replace(js, "      $('mapDepth').value = 'all';", "      $('mapDepth').value = '1';")
    js = replace(js, "      $('mapIncludeStubs').checked = false;", """      $('mapIncludeStubs').checked = false;
      setHash({ view:'map', focus:mapFocus, depth:'1', layer:'substantive', family:'all' });""")
    js = replace(js, "      svg.setPointerCapture(event.pointerId);", "      // Leave a tap on its original anchor. Only capture a real pan.")
    # The two-step map used to draw the outer nodes across the names on
    # the first ring. Leave horizontal room for those names on both sides.
    js = replace(js, """      const radius = distanceValue === 1
        ? Math.min(315, Math.max(215, ring.length * 24))
        : 335 + (distanceValue - 2) * 80;""", """      const twoRings = mode === '2' || mode === 'constellation';
      const radius = distanceValue === 1
        ? Math.min(twoRings ? 265 : 315, Math.max(215, ring.length * 24))
        : 335 + (distanceValue - 2) * 80;
      const horizontal = twoRings && distanceValue === 2 ? 610 : radius;""")
    js = replace(js, '          x: 600 + Math.cos(angle) * radius,', '          x: 600 + Math.cos(angle) * horizontal,')
    js = replace(js, "    $('graphNodes').innerHTML = nodes.map((node) => {", """    // In SVG, later shapes take clicks. Keep the named neighbours above
    // the background points and paint the selected entry last.
    const order = node => node.id === mapFocus ? 3 : mapPath.includes(node.id) ? 2 : focusNeighbours.has(node.id) || (wideView && overviewAnchors.has(node.id)) ? 1 : 0;
    $('graphNodes').innerHTML = [...nodes].sort((a,b) => order(a) - order(b)).map((node) => {""")
    js = replace(js, '      if (total > 4) mapPointerDragged = true;', """      if (!mapPointerDragged && total > (event.pointerType === 'touch' ? 9 : 5)) {
        mapPointerDragged = true;
        if (svg.hasPointerCapture && !svg.hasPointerCapture(event.pointerId)) svg.setPointerCapture(event.pointerId);
      }""")
    js = replace(js, "    svg.addEventListener('pointerup', finishMapPointer);", """    svg.addEventListener('pointerleave', event => {
      if (!mapPointerDragged) finishMapPointer(event);
    });
    svg.addEventListener('pointerup', finishMapPointer);""")
    js = js.replace('class="graph-node-link" href=', 'class="graph-node-link" tabindex="-1" href=')
    js = js.replace('class="graph-edge-link" href=', 'class="graph-edge-link" tabindex="-1" href=')
    js = js.replace('tabindex="0" role="button" aria-label=', 'tabindex="0" role="link" aria-label=')
    a = js.index('  function inspectNode(')
    b = js.index('  function inspectEdge(', a)
    part = js[a:b].replace('<button class="text-button inspect-edge" data-edge="${esc(edge.id)}">Inspect this connection</button>', '<a class="text-button" href="${mapHref({edge:edge.id})}">Inspect this connection</a>')
    part = part.replace("    bindCards($('mapInspector'));", """    bindCards($('mapInspector'));
    for (const link of $$('.entry-link', $('mapInspector'))) link.href = mapHref({focus:link.dataset.id});""")
    js = js[:a] + part + js[b:]
    js = js.replace("DATA.meta.described_entry_count, 'readable public entries'", "publicNodes.length, 'entries'")
    js = js.replace("'with reader connections'", "'linked to others'").replace("'developing or rich'", "'with several links'").replace("'reader relationship statements'", "'connections in the reader map'")
    js = replace(js, "      if (!query || !current.length) {", """      if (!query || !current.length) {
        active = -1;
        current = [];""")
    js = replace(js, "        const node = nodeById.get(input.dataset.selectedId) || bestNode(input.value);", """        if (!input.value.trim()) { showView('browse'); return; }
        const node = nodeById.get(input.dataset.selectedId) || bestNode(input.value);""")
    js = replace(js, '<div class="entry-actions">\n', """<div class="entry-actions">
        <a class="button" href="/neighbourhoods/?entry=${encodeURIComponent(node.id)}">Explore this neighbourhood</a>
""")
    # Provide a stable starting point for a bare #view=map bookmark.
    js = replace(js, "      const layer = sp.get('layer');", """      const layer = sp.get('layer') || 'substantive';""")
    js = replace(js, "      if (sp.get('focus')) {", """      if (!sp.get('focus') && !sp.has('depth')) {
        mapFocus = 'person_w_ross_ashby';
        $('mapSearch').value = nodeById.get(mapFocus).label;
      }
      if (sp.get('focus')) {""")
    return js


def main():
    text = INDEX.read_text()
    if MARK in text:
        if not PREVIOUS.is_file():
            raise ValueError('Restore the original reader input before replaying historical builds')
        text = PREVIOUS.read_text()
        INDEX.write_text(text)
        APP.write_bytes(PREVIOUS_APP.read_bytes())
    if '--reverse' in sys.argv:
        (DOCS / 'assets/reader-navigation.css').unlink(missing_ok=True)
        return
    PREVIOUS.parent.mkdir(parents=True, exist_ok=True)
    PREVIOUS.write_text(text)
    PREVIOUS_APP.write_bytes(APP.read_bytes())
    js = reader_app(APP.read_text())
    (DOCS / 'assets/app.js').write_text(js)
    (DOCS / 'assets/reader-navigation.css').write_text((SRC / 'navigation.css').read_text())
    INDEX.write_text(compose(text))


if __name__ == '__main__':
    main()
