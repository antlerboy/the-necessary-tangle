"""Add the first-party beacon to online pages; preserve explicit offline exports."""
from pathlib import Path
import sys

root = Path(sys.argv[1])
tag = '<script defer src="https://transduction.systems/events/analytics.js"></script>'
offline_marker = '<meta name="tangle-export" content="offline">'
for page in root.rglob("*.html"):
    text = page.read_text(encoding="utf-8")
    if offline_marker in text:
        clean = text.replace(tag, "")
        if clean != text:
            page.write_text(clean, encoding="utf-8")
        continue
    if "analytics.js" in text:
        continue
    if "</head>" in text:
        text = text.replace("</head>", tag + "</head>", 1)
    elif "</body>" in text:
        text = text.replace("</body>", tag + "</body>", 1)
    else:
        continue
    page.write_text(text, encoding="utf-8")
