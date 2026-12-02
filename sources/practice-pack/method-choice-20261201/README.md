# Practitioner method choice extension

Tested staged source for The Necessary Tangle. This adds one situation-led entry route alongside the existing practice pack. It doesn't replace the atlas, systemsmap, greebling, the PSTA knowledge community, or the 26 existing practice pages.

The 17 original synthetic exercises cover VSM, SSM, CSH, system dynamics, TRIZ, PSMs, complexity probes, second-order cybernetics, requisite variety, Oshry, Bateson, Churchman, Ackoff, Meadows, process improvement, evaluation, and optimisation. Each includes an explicit first step, sample output, limits, diagnostic questions, checks, next action, and editable worksheet. Broader traditions and epistemologies are labelled as such. These are AI-assisted editorial candidates. Human specialist review and an actual practitioner acceptance test haven't been recorded.

## Build and test

Use the bundled Node executable available on PATH.

    node build.mjs
    node --test test/*.test.cjs

Open public/index.html. Local assets, the static decision table, all worked comparisons, text equivalents, and worksheets work offline. Primary works and existing deeper practice pages need an internet connection. The browser worksheet export downloads JSON; entries aren't automatically retained after closing the page. Keep confidential cases out of a public or shared export.

The queue model is a discrete daily accounting exercise. Arrivals become available before the day's completions. Inputs stay constant. Capacity is a maximum, and actual completions can't exceed available cases. Decimal values can represent average case equivalents; use whole cases for a literal daily ledger. The model doesn't calculate waiting times or establish a feedback explanation.

## Source and rights treatment

data/sources.json records authors, edition or passage limits, primary URLs, verification status, and rights treatment. All new scenarios, prose, and worksheet prompts are original. External works are linked; source passages, diagrams, paid teaching assets, branded simulations, and third-party tools aren't redistributed. Bibliographic verification isn't evidence that a full book has been read. New interpretations are identified as editorial applications; they aren't attributed to Benjamin P Taylor as author or to the original thinkers as prescribed procedures.

The existing project's original-content CC BY-SA 4.0 and software MIT terms apply when accepted into that project. Linked works retain their own terms. Rights clearance for any later inclusion of private teaching material remains with commission 06. The package contains none.

The current ST0787 v1.2 page was checked on 1 December 2026. The page's K1, K2, S2, S3, and S9 concepts support editorial study mapping. These exercises don't establish competence, accreditation, SCiO endorsement, or an assessment result. Existing practice pages retain their own specific mappings. No podcast episode, book page, or PSTA offer is invented where an exact link hasn't been verified.

## Integration by the repository owner

Commission 02 owns the active repository claim. Commission 10 has not edited, committed, pushed, or deployed that checkout. The recovered baseline is commit 5c3cc7bb00d53cef91173be7e86050be9ccde676; commission 02's working tree contains later staged work.

After reviewing the package in the owner's checkout, build the publication projection and inspect a dry run:

    node build.mjs --publish-mode
    node integrate.mjs --target=<authorised-checkout>

Only the exclusive repository owner may apply it:

    node integrate.mjs --target=<authorised-checkout> --apply

The installer adds docs/systems-thinking/method-choice/, maintained source under sources/practice-pack/method-choice-20261201/, and one marked link in the existing practice home. It checkpoints the original public practice index, refuses to overwrite differing existing extension files, and is idempotent for identical files.

The owner must wire the build and integration command after the last existing practice generator in the versioned release pipeline. Otherwise a later rebuild can remove the marked entry link. Run the existing full make validate gate, current regression suite, and desktop/mobile browser checks in that owner's batch. Preserve homepage counts, animated logo behaviour, the quiet updates dot, graph/source/evidence identities, historical gates, and source-owner-reviewed assets. The extension adds no graph records or invented evidence IDs.

Default staging uses noindex and has no canonical. --publish-mode supplies the proposed canonical at https://transduction.systems/systems-thinking/method-choice/. This flag does not publish. The owner must include the route in the maintained sitemap, verify canonicals/robots in the final build, and verify the deployed commit and affected live URLs after an authorised release.

## Acceptance and recovery

The evidence accompanying this package distinguishes automated logic, static structure, browser checks, and simulated reviewer walkthroughs from human practitioner acceptance. Do not describe a model-generated walkthrough as a test with a real practitioner.

A practitioner acceptance session should start with a situation, choose a route, produce the first worksheet output, explain what it supports, and identify an inference it doesn't justify. Record the person's consent, observed difficulty, revised output, and any correction without committing personal or client information to the public repository.

No changes were made to the PSTA repository, learner delivery, other commissions' source, public access, private teaching assets, DNS, or external correspondence.


## Version 0.02 – completed follow-on work

Updated 2 December 2026. Saved attempts can now be reopened. The JSON includes worksheet notes, situation choices, and queue inputs. The preview applies nothing; existing notes are preserved by default. Replacing matching notes is a separate explicit choice. Earlier version 0.01 worksheet exports remain supported and leave context and omitted fields intact. No browser storage, account, upload, or network service is used.

Three worked outputs were completed: both SSM activity models and their dependencies; balancing measures and an explicit process-test decision; and qualitative observations/adverse signals for all three probes. These are labelled synthetic data.

Run `node --test --test-reporter=tap test/*.test.cjs`, then `node test/browser-v002.cjs`. The browser test requires Node 22+ with built-in WebSocket and an existing Chromium executable; set METHOD_CHOICE_BROWSER when it isn't at the Windows Chrome default. It uses a separate test profile and synthetic notes. Actual JSON downloads, preview/merge/replacement, legacy imports, refusal of invalid files, and generated print output are tested. Optional `test/inspect_print.py` uses pypdf, Pillow, and Poppler to inspect the printed output. Printing mirrors complete responses so long notes can flow across pages.

The default staging projection is also the offline export and carries the maintained tangle-export=offline marker. Publication mode remains a normal online page. This follows the current site's analytics boundary; it doesn't authorise any new telemetry.

The dated integration manifest records the exact public base and its freshness check. Check it against the owner's current main before applying; a README revision is not a lasting statement of the live head. Use its final pipeline, sitemap, and CI changes together; the installer alone doesn't wire the full release. Shared checkout and live publication remain with the allocated owner.

Use test/HUMAN_ACCEPTANCE.md and the blank test/acceptance-record.json for the remaining real practitioner test. Their existence isn't evidence that the test has taken place.

Reproduce the three consequential decision examples with `node test/reproduce-decisions.cjs`. The structured synthetic fixture and 13 regression tests cover timetable margins, balancing measures and denominators, probe records, and failure cases. They do not supply causal proof, authority to intervene, or professional accreditation.
