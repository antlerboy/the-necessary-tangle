# Editorial selection for the SysCoI collection

## Standing rule for scheduled and specifically requested updates

The same editorial process applies to routine intake, corrections, a request in issue 2, and a direct request to develop a particular subject. The existing publication worker still owns SysCoI intake. Keep the current schedule, checkpoints, exclusions, rights decisions, and publication cut-offs. A request about an existing atlas entry can justify reading and linking its sources without turning it into a new WordPress observation. A comparison never triggers distribution.

Before writing, check the deployed commit against main and any open change touching the same sources, entries, or release stage. Reconcile a pending deployment before repeating an edit. Reuse the canonical work and record the post as provenance. A later version keeps its identity. Match the current observation hash, revisit each passage it supported, and correct or retire an obsolete claim while preserving its history. Keep the scope test from 16 December.

For each affected neighbourhood, ask what the new evidence changes. Read in both directions. Check a work, a person, a concept, a practical use, a dispute, or a requirement where the text supports it. Follow the strongest promising lead into the existing graph. Read the second source before suggesting a comparison. Give each statement the existing relationship type, correct endpoints, direction, plain wording, scope, source identifiers, and a passage locator. Distinguish a source’s own claim, someone’s report of another person’s position, and an editorial interpretation. Only a documented necessity can enter the four prerequisite types. Record what is required, for what purpose, and under which conditions. Keep candidates open to review.

On a quiet run, check the unresolved intake and the existing relational depth priority queue. Examine a weakly connected entry near the last addition or a specifically requested question. Look first for an unsupported claim, a missing counterargument, a distinction hidden by a shared label, or a concrete application. Use the existing editorial record for an unresolved source or rights question. A checked absence is useful. There is no quota of additions. A listing, common name, popular hub, or overlap score cannot establish a new claim. If there is no warranted change, leave the graph and timestamps alone.

After changing a connection, inspect both endpoints in the neighbourhood reader. Follow one promising path and check what the passages actually establish. If a crucial step is an interpretation, say so. For a group, remove the apparent connecting entry, try source attributions only, and compare the result. For overlapping neighbourhoods, try both the raw shared count and the weighted order. A change of order may reflect a popular intermediary, repeated evidence, or a new source. It cannot justify another statement by itself. Do not add links to make a group survive. When an old worked example changes, check the evidence before updating that example or its tests. Keep the original dated reading recoverable.

The neighbourhood reader is a final projection. Always run it **after** the current graph stage, even for an update unrelated to SysCoI. A subsequent release must preserve the prior manifest and relationship packet in the established release history, point the prior stage at those inputs, and reverse the new stage before its predecessor. For the successor to 0.59, freeze both current SysCoI inputs in `sources/syscoi/releases/0.59/` and point `scripts/apply_neighbourhoods_59.py` there. Retain the dated research and reading inputs for both neighbourhood editions. Use a changed-intake stage for new observations. The two reading stages require unchanged observations. A post-backed statement can also use a passage from an independent source. Use one of `post_id` or `source_id` per passage. Only a post passage belongs in that post’s evidence list. Preserve and check both kinds. Leave the shared reader, its final projection, and the all-entry checks in place. The public statements and the register remain authoritative. Never edit the generated index directly.

Run `make validate` and the existing browser checks including `scripts/test_neighbourhoods_browser.cjs`. The final reader target includes `scripts/test_reading_paths.cjs`. The browser suite also tests the new paths, groups, evidence, directory, and exercises. Check the specific affected entries in the final build and on the deployed site. Verify the release, the observed post, the canonical work, the source passage, and a working link from the entry or register into `/neighbourhoods/`. Check that the active statements are reachable once per neighbour, that comparison links show both sides, and that no inferred prerequisite has appeared. A successful build alone does not confirm publication. Keep the pending reference until the live commit and public contents match.

To check the public files from the same revision, run `python3 scripts/verify_public_neighbourhoods.py --live <full-main-commit>` on that checkout. It compares the neighbourhoods with the public graph, checks both source files, every post, the works, the passages, and the separate audit, and checks the deployment again at the end. The check also verifies the published research, versioned reader assets, directory, and exercises. Match `further_connections`, `provisional_sessions`, and any earlier or current pending cases. The browser checks also follow links into the reader and check each reading’s route.

If the scheduled run cannot fetch the public JSON, inspect the existing ‘Publish The Necessary Tangle’ run for that exact main commit. Require the completed, successful deployment and live job, including ‘Verify live SysCoI evidence and all neighbourhoods’. Its `LIVE_NEIGHBOURHOODS` result is also in `validation/neighbourhoods/live.json` in the live check artefact. Match the revision, release, both fingerprints, and outstanding IDs. Report the check time and distinguish this evidence of what was served then from a fresh read. A branch build, a superseded run, and a count alone cannot verify publication. If the evidence is missing, inconsistent, or older than the change in question, leave it pending and retry verification without repeating the write.

## 0.62 candidate – 2 January 2027

Add public SysCoI observation 29915 as one grouped reading of Reid et al. (2012) and Tröger et al. (2024). Locate navigational feedback through extracellular traces and compare, explicitly editorially, the different physical substrates of history dependence with Shohat et al. (2022), post 29888. Exclude event-only notice 29917. Preserve the 0.61 packet and manifest; verify reversibility, exact-head validation, browser checks, and the live register and graph before release. No human editorial acceptance is implied.

## 0.61 candidate – 2 January 2027

Add public SysCoI observations 29911 and 29913 with three located candidate statements: Kamran's proposed VSM extensions, Velitchkov's inquiry into Butler's machine governor, and an explicitly editorial comparison of different kinds of self-regulation. Preserve 0.60 inputs and earlier decisions, exclude 29879 (a reading list), and do not assert priority of terminology, influence, empirical organisational outcomes, or equivalence of the two mechanisms. Verify the full reversible build, current and historical validators, browser checks and exact-head CI; then check live deployment, both work identities, each edge and both endpoints in the final neighbourhood reader. Human editorial acceptance remains pending.

## 0.59 – 30 December 2026

The 0.58 inputs are frozen in `sources/syscoi/releases/0.58/`. All 92 post observations, 71 continuing works, and existing decisions on those posts are unchanged. The register gains 37 further connections for 29414, 29430, 29545, 29688, 29807, 29810, 29833, and 29902. This brings the continuing set to 191 distinct statements. The full historical packet has 250. No post was added or distributed. Keep 29812 and 29814 excluded.

Earlier notice 29134 remains a signpost. Its link to `publication_fed_session_scopes` is documentary. The organisers’ descriptions support a separate reading of proposed topics. Check `audit.provisional_sessions` on quiet runs and look for an actual paper or proceedings before attributing a result. Neither a new name in the programme nor the absence of a pending current post settles this question.

## 0.58 – 29 December 2026

The same 92 observations describe 71 continuing works with 154 distinct statements in that part of the register. Six additional passages develop post 29902. No post was added, republished, or reclassified. The 0.57 observations and decisions are frozen in `sources/syscoi/releases/0.57/`. The earlier FedCSIS notice 29134 still needs an eligible work and a substantive reading. Keep that question separate from coverage of the 92 current observations.

## 0.57 candidate – 29 December 2026

Add public SysCoI 29902 as a candidate reading with a located, directed relationship to requisite variety. The source distinguishes variety of response from rate of adaptation, and proposes interventions rather than evaluating results. Preserve the frozen 0.56 history. Require full historical, current, reader, browser and live deployment validation before claiming release.

## 0.56 – 28 December 2026 (candidate)

Add SysCoI post 29888, a study of mechanical memory in unfolded crumpled Mylar. Connect the located experimental and modelling evidence to emergence across scales, distinguishing approximate return-point memory from ideal digital memory. Freeze the 0.55 observations and decisions. Run full exact-head validation, reader checks, and independent public graph/deployment verification before declaring publication.

## 0.55 – 27 December 2026 (candidate)

Add the grouped SCiO January programme reading (29885), with two located candidate connections: Carroll’s adaptation of leverage points and the Belgian session’s planned application of critical systems heuristics. Preserve all 0.54 observations and decisions, distinguish proposed practice from demonstrated results, and verify the full validation, public graph and live deployment gates before declaring publication.

## 0.54 – 26 December 2026 (candidate)

Add SysCoI post 29882 with a located, interpreted application of network analysis to occupation–industry specialisations and economic complexity. Preserve the frozen 0.53 inputs and all prior decisions. Data and Methods and Table 4/Figure 2 support association, not causation. Validate historical stages, the full current build, browser checks, and live public hashes and graph evidence before declaring publication.



## 0.53 – 19 December 2026 (candidate)

Add SysCoI post 29849 (Price et al., preprint) with two located, interpreted relationships: self-organisation and a bounded comparison with the existing vibrating-material reading 29398. Freeze 0.52 inputs, preserve prior review decisions and exclusions, and require the full validation/browser gates and live readback before declaring release. The observational association is not causal evidence and shared strings do not establish shared understanding.

## 0.52 corrected edition – 16 December 2026

The clinical services assessment (29833) replaces two out-of-scope notices. Verify all four connections and the absence of both withdrawn notices in the public register, evidence, and graph. Preserve the frozen 0.51 observations and all earlier decisions.

## Editorial scope from 16 December 2026

Review the public feed for changes. Only add a reading to either the public register or the atlas if the work itself makes a clear systems, cybernetics, or complexity contribution. Identify the passage, argument, practice, or finding and what it teaches or challenges. A public service subject, joint working, a funding call, a keyword, or a question supplied by an editor is insufficient. If evidence is unclear, leave the item out of both. Record the decision privately against the source and its aliases. Never treat an exclusion as a missed import.

A new analysis is a distinct work. For example, the Welsh Government notice and the UKRI call are outside scope. Taylor’s assessment of clinical services in Wales applies the Viable System Model, distinguishes coordination from recursion on page 7, and tests an alarm against a subsequent check on page 11. Include the analysis. A cited source remains a citation unless it qualifies independently.

Add a systems_contribution object to each new or revised observation. Supply a precise locator, the substantive claim, and content_sha256 matching the observed text. Recheck the decision on changes. Validate a specific, evidenced relationship to an existing entry before integration. A public URL alone qualifies for neither stage. These instructions supersede automatic inclusion elsewhere in this guide.


## Scope and visible result

The existing hourly publication worker owns this intake. There is no separate collector or new schedule. It observes public posts on WordPress site `130780538`, `https://stream.syscoi.com/`, and maintains `sources/syscoi/intake.json` in `antlerboy/the-necessary-tangle` on `main`.

The deterministic final build overlay publishes the resources at `https://transduction.systems/library/syscoi/`, with a stable `#post-<WordPress ID>` anchor for every eligible observation. Its JSON download is `/library/syscoi/intake.json`. New resources also appear in the searchable source register at `/library/`, under the `SysCoI reading` collection. An existing catalogue record is reused when the same primary URL is already present; the new public post is attached as provenance. A source-register link points to the dedicated collection.

Source registration is the first stage. The second uses `sources/syscoi/relationships.json` to connect each reading to the public atlas. Both stages belong to the same update. A catalogue entry, an author credit, an event notice, and a list of URLs cannot by themselves pass the test for a substantive connection.

The initial reconciliation covers the six public posts found after the 24 October 2026 intake through the check on 7 November. O’Rourke reuses `cybernetic_reading_orourke`, `src_syscoi_post_29183`, and `publication_syscoi_post_29183`. Five further resources enter the source register. The original TextbookLudos link returned HTTP 403 in November. The 12 December reading now points directly to the verified Ashby workshop. Other descriptions cite the primary page or the publisher’s own announcement and state any reading limits.

## Writer procedure

1. Read the latest repository `main` SHA, manifest, and this guide. Read WordPress public posts (`status=publish`), excluding password-protected posts. The 24 October 2026 publication cutoff applies only to the initial catch-up. On subsequent runs enumerate public posts ordered by `modified` descending, without a publication-date `after` filter, and paginate through the previous successful modified-time watermark plus an overlap. This includes genuinely new publications with an older/backdated publication date, even before 24 October. Also reconcile recently published public IDs and unresolved/retry records; never advance a watermark past a failed page. Periodically reconcile the full public-ID set so a change in timestamps cannot permanently hide a publication.
   At activation, retain the observation time and the public IDs/modified values already present in the overlap as an activation baseline in the existing ledger. The six seeded rows are the authorised initial catch-up. Full-ID reconciliation is a gap check, not permission to bulk-import untouched historical posts: add only genuinely new or changed publications after activation, those seed rows, or separately authorised reconciliation. An old post absent from this manifest is not automatically a new publication. Unchanged historical overlap rows remain baseline observations; they do not create TNT resources or social backfill.
2. For every new or changed public post, read its current rendered content. Preserve its ID, published GMT time, site-local modified timestamp, SHA-256 of the exact UTF-8 rendered content returned by WordPress, author attribution, observed URL, and outbound URLs. Never convert a draft into a resource, publish a WordPress draft, or use private content. Detect a previously ingested post becoming private/deleted and stop exposing private text; retain an appropriately minimal withdrawn provenance tombstone through a separately reviewed removal rather than republishing cached private material.
3. Check the earlier source register and graph before assigning an existing identity. Match the canonical primary resource URL, a verified alias, or an explicit bibliographic identity. The builder searches all existing sources and the entire library catalogue, and resolves existing node redirects. An `original_urls` match establishes identity automatically only for an explicitly labelled discovery-provenance record with one unique outbound destination; other outbound matches remain candidates. If several existing identities match, the writer must verify and provide `canonical_resource_id`, or the builder retains a separate resource with `identity_status: ambiguous_existing_matches` and recorded `match_candidates`. It never picks a lexicographic winner among ambiguous identities. Incidental citations and concepts that cite a work are not resource identities. Title resemblance alone does not establish identity. Distinct editions or substantive revisions must be distinguished or attached as versions, with the basis recorded.
4. Write a useful, attributed description from the published post and, for a link-only post, the original public destination. Preserve the user’s substantive description where it is their writing. Attribute third-party claims and respect source quotation limits; do not copy full articles or publicise private material. Record exact source URLs and page/section locators. If a destination is inaccessible, keep the verified discovery title/link and the precise limitation. Do not invent unseen content. Resource authors are distinct from the SysCoI poster.
5. Merge complete rows by `site_id` plus `post_id`, retaining all other rows, existing fields, and version history. `python3 scripts/merge_syscoi_intake.py /tmp/incoming-public-posts.json` performs the local merge and prints a no-change result when unchanged. An input can be an array of rows or an object with a `posts` array. Do not update timestamps merely because an unchanged poll occurred, and do not commit an unchanged manifest.
6. Compare every current post and its content hash with the decisions in `sources/syscoi/relationships.json`. Include unresolved entries in `/library/syscoi/audit.json` and check previous omissions even on a quiet run. Revisit the passage, distinguish quotations from commentary, reuse the canonical work, and identify the scope of the relationship. Multiple excerpts may support distinct arguments in one work. Preserve separate evidence for each. Link to a relevant practice, concept, disagreement, or other work where the source supports it. Use the existing directed relationship vocabulary. Keep a comparison distinct from an assertion of influence. Mark new readings as candidates. Preserve previous review decisions.
7. Record the post ID, current hash, and either the canonical atlas ID or a precise reason and follow-up under `pending`. Supply the passage URL, locator, and post ID for each end of a comparison. Recheck the complete set of edges when the source changes. Keep stable identities and the source history. Reconcile groups by actual work identity, including overlapping historical releases. Do not create a duplicate node for a revision or add generic links to raise a count.
8. For a changed graph follow the repository’s release process. Apply the next reversible stage, keep historical checks at their own versions, and maintain the current decision file. Preserve a frozen copy of the previous packet before extending it into a new numbered release. Test with `make validate` including the relationship and reader checks. Use a single commit based on the observed main SHA and a guarded ref update. On conflict, reread main, merge only intended changes, and rerun validation. A quiet, reconciled run needs no commit.
9. Check the successful Pages run and live `/deployment.json`, `/reader-edition.json`, `/library/syscoi/intake.json`, `/library/syscoi/audit.json`, and `/assets/public-data.json`. Compare the commit, release, manifest and packet hashes, each post hash, canonical node, relationship endpoints, evidence, and visible reading link. Report distinct works, additions, revisions, reuses, and unresolved cases separately. Keep pending cases open in the existing ledger. Retry unfinished destinations only and never backfill social distribution from this process.

The hourly worker’s enabled state and successful execution must also be monitored. This repository does not make a paused or failed automation run. An end-to-end unattended run is a separate operational check from a successful build and deployment.

## Manifest contract

Top-level fields are `schema_version: 1`, `site_id: 130780538`, `site_url`, `initial_publication_cutoff`, and `posts`.

Each post row contains:

- `post_id` (integer), `post_url`, and decoded plain-text `title`.
- `status: "publish"` and `password_protected: false`, verified from the current WordPress read.
- `published_gmt` (ISO timestamp with `Z`), `modified_local` (the exact site-local WordPress timestamp), `content_sha256` (64 lowercase hex characters), `author_id`, and public `author_name`.
- `primary_url`, `original_urls` (observed outbound URLs, including original tracking forms), and `canonical_aliases` (only verified same-resource aliases). The comparison key removes `www.`, a trailing slash, fragments, and known tracking parameters, and normalises the scheme. It retains meaningful query parameters. Original URLs remain in provenance.
- Optional `canonical_resource_id`, naming an actually matched catalogue, source, or canonical atlas node ID. An unsupported ID fails validation. Leave this out for new resources.
- `source_authors`, `description`, and `description_status` (`source_scoped_summary` or `link_only_access_limited`). The latter explicitly distinguishes a retained link from a description of material that has been read.
- `description_sources`: objects with a public `url`, a specific `locator`, and `checked_at` date.
- `versions`: objects with `modified_local`, `content_sha256`, `observed_at`, and, where available, the observed `post_url` and `original_urls`. Preserve earlier observations when the current post changes. The current modified/hash pair must occur exactly once.

Use the six real rows in the manifest as examples. The source projection is additive: earlier curated source rows retain their existing fields; new continuously maintained provenance rows can be updated in place under their stable IDs. Each public output post records its canonical resource resolution, existing source/node/catalogue IDs, and current hash. No-op runs preserve identical generated data.

## Build and verification

The original source stage follows the 0.41 checks. The relationship stage follows 0.46, before method choice. The validator checks reversal, idempotence, and rejection of missing decisions, revised texts, and isolated works. The browser tests check the graph against the actual static reading list and passage references at desktop and mobile widths. The October audit uses the union of three dated review files. It counts distinct post IDs and excludes catalogue membership from the connection test.

## 0.48 continuation stage

The 0.47 manifest and editorial packet are frozen in `sources/syscoi/releases/0.47/`. Their historical source and relationship validations run before the 0.48 stage. The current manifest is extended with the two observed post versions; the current packet adds the located recoveries of four earlier reading leads. A release candidate must pass both historical and current gates, including the current graph and reading links. The outstanding FedCSIS call is a discovery notice until a substantive session or paper can be read.

### 0.49 source revision (13 December 2026)

The 0.48 manifest and relationship packet are frozen in `sources/syscoi/releases/0.48/` for historical validation. The reversible 0.49 stage accepts only the re-observation of post 29797, preserving the earlier version, atlas identity, edge, locator and review state. The current source and evidence hashes must agree; no new graph connection or editorial acceptance is implied.

### 0.50 intake (15 December 2026)

Freeze the 0.49 manifest and packet at `sources/syscoi/releases/0.49/` before applying the two new posts 29807 and 29808. Preserve the former graph, review state and source versions. The HLS research invitation and Leal Ascencio’s conceptual paper have four located candidate connections; neither is presented as an evaluated intervention. The existing FedCSIS call remains pending substantive session evidence. The full historical and current gates run in release order before publication.

### 0.51 intake (15 December 2026)

Freeze 0.50 inputs. Add verified public post 29810 and three source-located candidate relationships on evaluation and boundary critique, reflexivity, and collective learning. The HLS cross-reading is visible on both reading records. Preserve previous evidence and the FedCSIS pending item. Test full history, current graph and actual deployed public register and evidence; do not infer intellectual acceptance or evaluated results.
