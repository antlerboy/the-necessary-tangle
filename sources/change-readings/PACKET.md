# Change-making reader 1.0

Authorised by commission 02 on 1 December 2026. Canonical submission: issue 2,
comment 7247569581. Publication follows the standing authority in AGENTS.md after
the relevant checks; that authority does not confer editorial acceptance.

`article-inventory.json` records every one of the 73 unique destinations linked
from the Leadership Centre article library as observed on 1 December. Seventy
destinations resolved; Action Learning, Learning Organisations, and Transactional
Analysis returned 502. Destination retrieval is not substantive reading.

The later independent check in `availability.json` reached all 73 article
destinations and all six primary references. It preserves the initial source-pass
observations rather than rewriting them. The exact MIT chapter is linked through
its working publisher HTTP address because its HTTPS endpoint failed certificate
hostname validation. No TLS verification was bypassed. Availability does not
change the recorded extent of substantive reading or confer reuse rights.

`evidence-packet.json` contains six original reading accounts, each with the core
article, a separate primary reference, date or explicit date gap, locators,
inspection scope, rights, practical questions, and limits. The Grint thinkpiece
and Ganz interview transcript were fully readable. Bradshaw, Moore and Khagram,
Schein, and the MIT learning-history chapter have partial primary inspection;
their access limits are retained in the public reader. The six core articles
were read. The other 67 remain a review queue.

No source text, diagram, photograph, transcript, private conversation, or full
third-party corpus is imported. Source titles and links retain attribution.
The Leadership Centre catalogue descriptions are mismatched in several places
and are not used as article summaries or authorship evidence. Its footer does
not establish article dates or an open-content licence.

The service-change case, exercises, and reading order are original editorial
applications. They do not imply historical influence, necessary dependence,
causation, effectiveness, or a shared framework among the authors. Canonical
graph nodes, profiles, edges, sources, evidence, claims, and journeys are unchanged.
The searchable source register is a separate catalogue. Existing IDs are reused
when a source URL already exists; ambiguous matches fail the build.

## Build and verification

`make validate` retains the historical gates and applies this companion after
release 0.45. `validate_change_readings.py` checks source identity, reading scope,
all local links and fragments, the register, and protected routes.
`test_change_readings_browser.cjs` checks the guide and register at 390 and 1440
pixels, keyboard source access, source limitations, history, discovery, source
search, and mobile containment. Existing logo, adventure, dependency, practice,
and historical browser tests remain in the workflows.

No test result or publication is asserted by this source packet. Results belong
to validation logs, the PR/Publish workflow, and independent live readback.

The portable HTML is explicitly marked as an offline export. Publication must
leave it free of scripts and automatic resource requests. The real analytics
postprocessor is covered by `test_portable_guide_publication.py`, and the live
browser check inspects the served download rather than only the pre-publication
file. Normal online-page analytics are retained.

## Rollback

Revert the companion commit and redeploy the previous verified main revision.
No database, DNS, access, or contribution-inbox mutation is required. Historical
editions and the source-owner-reviewed Systemic Evolution package are untouched.
