.PHONY: build build-base apply-current apply-practice apply-missing-entry-reports validate serve clean

build: build-base apply-current apply-practice apply-september apply-intake apply-maps apply-library apply-missing-entry-reports apply-submission-review apply-claim-lab apply-weaver apply-update-30 apply-update-31 apply-update-32 apply-update-33 apply-update-34 apply-saidtosomeone apply-update-35 apply-cybernetic-readings apply-isss-wiki apply-update-36 apply-update-37 apply-update-38 apply-update-39 apply-update-40 apply-update-41 apply-readable-atlas apply-syscoi-intake apply-complexity-eight-days apply-sysprac26 apply-making-things-change apply-adventure-42 apply-reader-opening apply-first-pass-depth-44 apply-biographies-45 apply-feedback-observations apply-change-readings apply-modelling-depth-46 apply-syscoi-relationships apply-syscoi-recovery-48 apply-syscoi-revision-49 apply-syscoi-intake-50 apply-syscoi-intake-51 apply-syscoi-intake-52 apply-syscoi-intake-53 apply-syscoi-intake-54 apply-syscoi-intake-55 apply-syscoi-intake-56 apply-syscoi-intake-57 apply-neighbourhoods-58 apply-neighbourhoods-59 apply-syscoi-intake-60 apply-syscoi-intake-61 apply-syscoi-intake-62
	$(MAKE) apply-method-choice
	$(MAKE) reader-navigation

# Historical validators assert historical release identifiers. Rebuild that
# baseline, run its gates, then apply and validate the current release.
build-base:
	python3 scripts/build_reader_navigation.py --reverse
	python3 scripts/apply_syscoi_intake_62.py --reverse
	python3 scripts/apply_syscoi_intake_61.py --reverse
	python3 scripts/apply_syscoi_intake_60.py --reverse
	python3 scripts/apply_neighbourhoods_59.py --reverse
	python3 scripts/apply_neighbourhoods_58.py --reverse
	python3 scripts/apply_syscoi_intake_57.py --reverse
	python3 scripts/apply_syscoi_intake_56.py --reverse
	python3 scripts/apply_syscoi_intake_55.py --reverse
	python3 scripts/apply_syscoi_intake_54.py --reverse
	python3 scripts/apply_syscoi_intake_53.py --reverse
	python3 scripts/apply_syscoi_intake_52.py --reverse
	python3 scripts/apply_syscoi_intake_51.py --reverse
	python3 scripts/apply_syscoi_intake_50.py --reverse
	python3 scripts/apply_syscoi_revision_49.py --reverse
	python3 scripts/apply_syscoi_recovery_48.py --reverse
	python3 scripts/apply_syscoi_relationships.py --reverse
	python3 scripts/apply_modelling_depth_46.py --reverse
	python3 scripts/build_change_readings.py --reverse
	python3 scripts/reconcile_feedback_observations.py --reverse
	python3 scripts/build_dependency_reader.py --reverse
	python3 scripts/apply_biographies_45.py --reverse
	python3 scripts/apply_first_pass_depth_44.py --reverse
	python3 scripts/build_reader_opening.py --reverse
	python3 scripts/build_adventure_42.py --reverse
	python3 scripts/prepare_syscoi_intake_baseline.py
	python3 scripts/prepare_update_41_baseline.py
	python3 scripts/prepare_update_40_baseline.py
	python3 scripts/prepare_update_39_baseline.py
	python3 scripts/prepare_update_38_baseline.py
	python3 scripts/prepare_update_37_baseline.py
	python3 scripts/prepare_update_36_baseline.py
	python3 scripts/prepare_update_35_baseline.py
	python3 scripts/prepare_update_34_baseline.py
	python3 scripts/prepare_update_33_baseline.py
	python3 scripts/prepare_update_32_baseline.py
	python3 scripts/prepare_update_31_baseline.py
	python3 scripts/patch_reader_31.py --reverse
	python3 scripts/prepare_update_30_baseline.py
	python3 scripts/prepare_weaver_29_baseline.py
	python3 scripts/prepare_missing_entry_reports_27_baseline.py
	python3 scripts/prepare_library_26_baseline.py
	python3 scripts/prepare_intake_20260918_baseline.py
	python3 scripts/prepare_september_baseline.py
	python3 scripts/prepare_release_22_baseline.py
	python3 scripts/build_public_data.py
	python3 scripts/apply_release_overrides.py
	python3 scripts/apply_constellation_07.py
	python3 scripts/apply_expansion_08.py
	python3 scripts/apply_iteration_09.py
	python3 scripts/apply_iteration_10.py
	python3 scripts/apply_iteration_11.py
	python3 scripts/apply_iteration_12.py
	python3 scripts/apply_iteration_13.py
	python3 scripts/apply_iteration_14.py
	python3 scripts/apply_iteration_15.py
	python3 scripts/refresh_graph_snapshot.py
	python3 scripts/patch_public_site.py
	python3 scripts/patch_constellation_07.py
	python3 scripts/patch_expansion_08.py
	python3 scripts/patch_iteration_09.py
	python3 scripts/patch_iteration_10.py
	python3 scripts/patch_iteration_11.py
	python3 scripts/patch_iteration_12.py
	python3 scripts/normalise_iteration_11_dot.py
	python3 scripts/patch_iteration_13.py
	python3 scripts/patch_iteration_14.py
	python3 scripts/patch_iteration_15.py
	python3 scripts/prepare_map_hotfix_19.py
	python3 scripts/patch_map_usability_hotfix.py
	python3 scripts/apply_iteration_16.py
	python3 scripts/apply_relational_depth_16.py
	python3 scripts/apply_overnight_review.py
	python3 scripts/apply_adversarial_review.py
	python3 scripts/apply_doncaster_lineage.py
	python3 scripts/refresh_graph_snapshot.py
	python3 scripts/patch_iteration_16.py
	python3 scripts/patch_overnight_experience.py
	python3 scripts/patch_adversarial_experience.py
	python3 scripts/apply_iteration_17.py
	python3 scripts/refresh_graph_snapshot.py
	python3 scripts/patch_iteration_17.py
	python3 scripts/sync_release_docs_17.py
	python3 scripts/apply_iteration_18.py
	python3 scripts/finalise_public_entries_18.py
	python3 scripts/stamp_current_projections_18.py
	python3 scripts/finalise_observation_compat_18.py
	python3 scripts/refresh_graph_snapshot.py
	python3 scripts/patch_iteration_18.py
	python3 scripts/sync_release_docs_18.py
	python3 scripts/finalise_work_spine_18.py
	python3 scripts/patch_validator_compat_18.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/finalise_public_interface_18.py
	python3 scripts/apply_iteration_19.py
	python3 scripts/stamp_current_projections_19.py
	python3 scripts/refresh_relational_document_19.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/refresh_graph_snapshot.py
	python3 scripts/patch_validator_compat_19.py
	python3 scripts/patch_iteration_19.py
	python3 scripts/repair_map_links_19.py
	python3 scripts/apply_castellani_complexity_map.py
	python3 scripts/refresh_graph_snapshot.py
	python3 scripts/build_systemic_evolution_reconciliation.py
	python3 scripts/apply_prior_maps_20.py
	python3 scripts/apply_release_205.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/refresh_graph_snapshot.py
	python3 scripts/patch_validator_compat_20.py
	python3 scripts/prepare_reader_203_deployment.py
	python3 scripts/prepare_reader_204_deployment.py
	python3 scripts/prepare_reader_205_deployment.py
	python3 scripts/apply_release_21.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/prepare_reader_21_deployment.py
	python3 -c "from pathlib import Path; Path('documentation/publication-risks.md').unlink(missing_ok=True)"

apply-current:
	python3 scripts/apply_release_22.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/test_events_snapshot.py
	python3 scripts/integrate_systems_events.py
	python3 scripts/ensure_feedback_controls.py

apply-practice:
	python3 scripts/build_practice_pack.py
	python3 scripts/apply_practice_pack.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/link_practice_pack.py
	python3 scripts/ensure_feedback_controls.py
	python3 scripts/package_practice_pack.py

validate: build-base
	python3 scripts/validate_work_spine.py
	python3 scripts/validate_public.py
	python3 scripts/validate_constellation.py
	python3 scripts/validate_expansion_08.py
	python3 scripts/validate_iteration_09.py
	python3 scripts/validate_iteration_10.py
	python3 scripts/validate_iteration_11.py
	python3 scripts/validate_iteration_12.py
	python3 scripts/validate_iteration_13.py
	python3 scripts/finalise_public_interface_18.py
	python3 scripts/validate_iteration_14.py
	python3 scripts/validate_iteration_15.py
	python3 scripts/validate_map_usability_hotfix.py
	python3 scripts/validate_iteration_16.py
	python3 scripts/validate_overnight_experience.py
	python3 scripts/validate_adversarial_review.py
	python3 scripts/validate_doncaster_lineage.py
	python3 scripts/validate_iteration_17.py
	python3 scripts/validate_iteration_18.py
	python3 scripts/prepare_release_22_baseline.py --reader-only
	python3 scripts/patch_iteration_19.py
	python3 scripts/validate_iteration_19.py
	python3 scripts/validate_prior_maps_20.py
	python3 scripts/apply_release_205.py
	python3 scripts/prepare_reader_203_deployment.py
	python3 scripts/prepare_reader_204_deployment.py
	python3 scripts/prepare_reader_205_deployment.py
	python3 scripts/validate_release_205.py
	python3 scripts/apply_release_21.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/prepare_reader_21_deployment.py
	python3 scripts/validate_release_21.py
	$(MAKE) apply-current
	python3 scripts/validate_public.py
	python3 scripts/validate_work_spine.py
	python3 scripts/validate_release_22.py
	node scripts/test_release_22_interactions.js
	./scripts/check_javascript.sh
	$(MAKE) apply-practice
	python3 scripts/validate_public.py
	python3 scripts/validate_practice_pack.py
	node scripts/test_practice_pack.js
	./scripts/check_javascript.sh
	$(MAKE) apply-september
	python3 scripts/validate_september_connections.py
	$(MAKE) apply-intake
	python3 scripts/validate_public.py
	python3 scripts/validate_intake_20260918.py
	./scripts/check_javascript.sh
	$(MAKE) apply-maps
	python3 scripts/validate_public.py
	python3 scripts/validate_maps_review.py
	$(MAKE) apply-library
	python3 scripts/validate_public.py
	python3 scripts/validate_library_26.py
	./scripts/check_javascript.sh
	$(MAKE) apply-missing-entry-reports
	python3 scripts/validate_public.py
	python3 scripts/validate_missing_entry_reports_27.py
	./scripts/check_javascript.sh
	$(MAKE) apply-submission-review
	$(MAKE) apply-claim-lab
	python3 scripts/validate_claim_lab.py
	$(MAKE) apply-weaver
	python3 scripts/validate_public.py
	python3 scripts/validate_weaver_29.py
	$(MAKE) apply-update-30
	python3 scripts/validate_public.py
	python3 scripts/validate_update_30.py
	$(MAKE) apply-update-31
	python3 scripts/validate_public.py
	python3 scripts/validate_update_31.py
	$(MAKE) apply-update-32
	python3 scripts/validate_public.py
	python3 scripts/validate_update_32.py
	$(MAKE) apply-update-33
	python3 scripts/validate_public.py
	python3 scripts/validate_update_33.py
	$(MAKE) apply-update-34
	python3 scripts/validate_public.py
	python3 scripts/validate_update_34.py
	$(MAKE) apply-saidtosomeone
	$(MAKE) apply-update-35
	python3 scripts/validate_public.py
	python3 scripts/validate_update_35.py
	$(MAKE) apply-cybernetic-readings
	$(MAKE) apply-isss-wiki
	$(MAKE) apply-update-36
	$(MAKE) apply-readable-atlas
	python3 scripts/validate_update_36.py
	$(MAKE) apply-update-37
	$(MAKE) apply-readable-atlas
	python3 scripts/validate_update_37.py
	$(MAKE) apply-update-38
	$(MAKE) apply-readable-atlas
	python3 scripts/validate_update_38.py
	$(MAKE) apply-update-39
	$(MAKE) apply-readable-atlas
	python3 scripts/validate_update_39.py
	$(MAKE) apply-update-40
	$(MAKE) apply-readable-atlas
	python3 scripts/validate_update_40.py
	$(MAKE) apply-update-41
	$(MAKE) apply-readable-atlas
	python3 scripts/validate_update_41.py
	$(MAKE) apply-syscoi-intake
	SYSCOI_INTAKE_MANIFEST=sources/syscoi/releases/0.47/intake.json python3 scripts/validate_syscoi_intake.py
	$(MAKE) apply-complexity-eight-days
	$(MAKE) apply-sysprac26
	$(MAKE) apply-making-things-change
	python3 scripts/validate_readable_atlas.py
	$(MAKE) apply-adventure-42
	python3 scripts/validate_adventure_42.py
	node scripts/test_adventure_42.cjs
	$(MAKE) apply-reader-opening
	python3 scripts/validate_reader_opening.py
	python3 scripts/validate_public.py
	$(MAKE) apply-first-pass-depth-44
	python3 scripts/validate_first_pass_depth_44.py
	python3 scripts/validate_public.py
	$(MAKE) apply-biographies-45
	python3 scripts/validate_biographies_45.py
	node scripts/test_dependency_model.cjs
	python3 scripts/validate_dependency_reader.py
	python3 scripts/validate_public.py
	$(MAKE) apply-feedback-observations
	python3 scripts/reconcile_feedback_observations.py --check
	python3 scripts/validate_public.py
	$(MAKE) apply-change-readings
	python3 scripts/validate_change_readings.py
	python3 scripts/test_portable_guide_publication.py
	$(MAKE) apply-modelling-depth-46
	SYSCOI_INTAKE_MANIFEST=sources/syscoi/releases/0.47/intake.json python3 scripts/validate_modelling_depth_46.py
	node scripts/test_modelling_depth_46.cjs
	node --check sources/modelling-depth-46/loop-reader.js
	python3 scripts/reconcile_feedback_observations.py --check
	python3 scripts/validate_public.py
	python3 scripts/validate_readable_atlas.py
	python3 scripts/validate_dependency_reader.py
	python3 scripts/test_portable_guide_publication.py
	python3 scripts/validate_change_readings_stage2.py
	$(MAKE) apply-syscoi-relationships
	python3 scripts/validate_syscoi_relationships.py
	python3 scripts/validate_public.py
	python3 scripts/validate_readable_atlas.py
	python3 scripts/validate_dependency_reader.py
	python3 scripts/reconcile_feedback_observations.py --check
	python3 scripts/validate_change_readings_stage2.py
	python3 scripts/test_portable_guide_publication.py
	$(MAKE) apply-syscoi-recovery-48
	python3 scripts/validate_syscoi_recovery_48.py
	python3 scripts/validate_public.py
	python3 scripts/validate_readable_atlas.py
	python3 scripts/validate_dependency_reader.py
	python3 scripts/reconcile_feedback_observations.py --check
	$(MAKE) apply-syscoi-revision-49
	python3 scripts/validate_syscoi_revision_49.py
	python3 scripts/validate_public.py
	python3 scripts/validate_readable_atlas.py
	python3 scripts/validate_dependency_reader.py
	python3 scripts/reconcile_feedback_observations.py --check
	$(MAKE) apply-syscoi-intake-50
	python3 scripts/validate_syscoi_intake_50.py
	python3 scripts/validate_public.py
	python3 scripts/validate_readable_atlas.py
	python3 scripts/validate_dependency_reader.py
	python3 scripts/reconcile_feedback_observations.py --check
	$(MAKE) apply-syscoi-intake-51
	python3 scripts/validate_syscoi_intake_51.py
	python3 scripts/validate_public.py
	python3 scripts/validate_readable_atlas.py
	python3 scripts/validate_dependency_reader.py
	python3 scripts/reconcile_feedback_observations.py --check
	$(MAKE) apply-syscoi-intake-52
	python3 scripts/validate_syscoi_intake_52.py
	$(MAKE) apply-syscoi-intake-53
	python3 scripts/validate_syscoi_intake_53.py
	$(MAKE) apply-syscoi-intake-54
	python3 scripts/validate_syscoi_intake_54.py
	$(MAKE) apply-syscoi-intake-55
	python3 scripts/validate_syscoi_intake_55.py
	$(MAKE) apply-syscoi-intake-56
	python3 scripts/validate_syscoi_intake_56.py
	$(MAKE) apply-syscoi-intake-57
	python3 scripts/validate_syscoi_intake_57.py
	$(MAKE) apply-neighbourhoods-58
	python3 scripts/validate_neighbourhoods_58.py
	$(MAKE) apply-neighbourhoods-59
	python3 scripts/validate_neighbourhoods_59.py
	$(MAKE) apply-syscoi-intake-60
	python3 scripts/validate_syscoi_intake_60.py
	$(MAKE) apply-syscoi-intake-61
	python3 scripts/validate_syscoi_intake_61.py
	$(MAKE) apply-syscoi-intake-62
	python3 scripts/validate_syscoi_intake_62.py
	python3 scripts/validate_public.py
	python3 scripts/validate_readable_atlas.py
	python3 scripts/validate_dependency_reader.py
	python3 scripts/reconcile_feedback_observations.py --check
	$(MAKE) reader-navigation
	$(MAKE) validate-method-choice

apply-missing-entry-reports:
	python3 scripts/apply_missing_entry_reports_27.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/ensure_feedback_controls.py
	python3 scripts/build_living_mark_images.py

apply-library:
	python3 scripts/apply_library_26.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/ensure_feedback_controls.py
	python3 scripts/build_living_mark_images.py

apply-maps:
	python3 scripts/snapshot_maps_input.py
	python3 scripts/apply_maps_review.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/ensure_feedback_controls.py
	python3 scripts/build_living_mark_images.py

apply-intake:
	python3 scripts/apply_intake_20260918.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/ensure_feedback_controls.py
	python3 scripts/build_living_mark_images.py

apply-september:
	python3 scripts/apply_september_connections.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/ensure_feedback_controls.py
	python3 scripts/build_living_mark_images.py

serve: build
	python3 -m http.server 8000 --directory docs

clean:
	rm -rf validation/*.png validation/*.txt

apply-submission-review:
	python3 scripts/apply_submission_review_20260925.py

apply-claim-lab:
	python3 scripts/build_claim_lab.py

apply-weaver:
	python3 scripts/apply_weaver_29.py
	python3 scripts/build_public_knowledge.py

apply-update-30:
	python3 scripts/apply_update_30.py
	python3 scripts/build_public_knowledge.py

apply-update-31:
	python3 scripts/apply_update_31.py
	python3 scripts/build_public_knowledge.py
	python3 scripts/patch_reader_31.py

apply-update-32:
	python3 scripts/apply_update_32.py
	python3 scripts/build_public_knowledge.py

apply-update-33:
	python3 scripts/apply_update_33.py
	python3 scripts/build_public_knowledge.py

apply-update-34:
	python3 scripts/apply_update_34.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-saidtosomeone
apply-saidtosomeone:
	python3 scripts/build_saidtosomeone.py

.PHONY: apply-update-35
apply-update-35:
	python3 scripts/apply_update_35.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-cybernetic-readings
apply-cybernetic-readings:
	python3 scripts/build_cybernetic_readings.py

.PHONY: apply-isss-wiki
apply-isss-wiki:
	python3 scripts/build_isss_wiki.py

.PHONY: apply-readable-atlas
apply-readable-atlas:
	python3 scripts/build_readable_atlas.py

.PHONY: apply-syscoi-intake
apply-syscoi-intake:
	SYSCOI_INTAKE_MANIFEST=sources/syscoi/releases/0.47/intake.json python3 scripts/build_syscoi_intake.py

.PHONY: apply-update-36
apply-update-36:
	python3 scripts/apply_update_36.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-update-37
apply-update-37:
	python3 scripts/apply_update_37.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-update-38
apply-update-38:
	python3 scripts/apply_update_38.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-update-39
apply-update-39:
	python3 scripts/apply_update_39.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-update-40
apply-update-40:
	python3 scripts/apply_update_40.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-update-41
apply-update-41:
	python3 scripts/apply_update_41.py
	python3 scripts/build_public_knowledge.py

.PHONY: apply-complexity-eight-days
apply-complexity-eight-days:
	python3 scripts/build_complexity_eight_days.py

.PHONY: apply-sysprac26
apply-sysprac26:
	python3 scripts/build_sysprac26.py

.PHONY: apply-making-things-change
apply-making-things-change:
	python3 scripts/build_making_things_change.py

.PHONY: apply-adventure-42
apply-adventure-42:
	python3 scripts/build_adventure_42.py

.PHONY: apply-reader-opening
apply-reader-opening:
	python3 scripts/build_reader_opening.py

.PHONY: apply-feedback-observations
apply-feedback-observations:
	python3 scripts/reconcile_feedback_observations.py

.PHONY: apply-first-pass-depth-44
apply-first-pass-depth-44:
	python3 scripts/apply_first_pass_depth_44.py
	node scripts/test_random_entry_all.cjs

.PHONY: apply-biographies-45
apply-biographies-45:
	python3 scripts/apply_biographies_45.py
	python3 scripts/build_dependency_reader.py
	node scripts/test_random_entry_all.cjs

.PHONY: apply-change-readings
apply-change-readings:
	python3 scripts/build_change_readings.py

.PHONY: apply-modelling-depth-46
apply-modelling-depth-46:
	python3 scripts/apply_modelling_depth_46.py

.PHONY: apply-method-choice validate-method-choice
apply-method-choice:
	node scripts/build_method_choice.mjs

validate-method-choice:
	node scripts/validate_method_choice.mjs

.PHONY: apply-syscoi-relationships
apply-syscoi-relationships:
	python3 scripts/apply_syscoi_relationships.py

.PHONY: reader-navigation
reader-navigation:
	python3 scripts/build_reader_navigation.py
	node --check docs/assets/app.js
	python3 scripts/build_neighbourhoods.py
	node --check docs/neighbourhoods/reader.js
	node scripts/test_neighbourhoods.cjs
	node scripts/test_reading_paths.cjs
	python3 scripts/verify_public_neighbourhoods.py

.PHONY: apply-syscoi-recovery-48
apply-syscoi-recovery-48:
	python3 scripts/apply_syscoi_recovery_48.py

.PHONY: apply-syscoi-revision-49
apply-syscoi-revision-49:
	python3 scripts/apply_syscoi_revision_49.py

.PHONY: apply-syscoi-intake-50
apply-syscoi-intake-50:
	python3 scripts/apply_syscoi_intake_50.py

.PHONY: apply-syscoi-intake-51
apply-syscoi-intake-51:
	python3 scripts/apply_syscoi_intake_51.py

.PHONY: apply-syscoi-intake-52
apply-syscoi-intake-52:
	python3 scripts/apply_syscoi_intake_52.py

.PHONY: apply-syscoi-intake-53
apply-syscoi-intake-53:
	python3 scripts/apply_syscoi_intake_53.py

.PHONY: apply-syscoi-intake-54
apply-syscoi-intake-54:
	python3 scripts/apply_syscoi_intake_54.py

.PHONY: apply-syscoi-intake-55
apply-syscoi-intake-55:
	python3 scripts/apply_syscoi_intake_55.py

.PHONY: apply-syscoi-intake-56
apply-syscoi-intake-56:
	python3 scripts/apply_syscoi_intake_56.py

.PHONY: apply-syscoi-intake-57
apply-syscoi-intake-57:
	python3 scripts/apply_syscoi_intake_57.py

.PHONY: apply-neighbourhoods-58
apply-neighbourhoods-58:
	python3 scripts/apply_neighbourhoods_58.py

.PHONY: apply-neighbourhoods-59
apply-neighbourhoods-59:
	python3 scripts/apply_neighbourhoods_59.py

.PHONY: apply-syscoi-intake-60
apply-syscoi-intake-60:
	python3 scripts/apply_syscoi_intake_60.py

.PHONY: apply-syscoi-intake-61
apply-syscoi-intake-61:
	python3 scripts/apply_syscoi_intake_61.py

.PHONY: apply-syscoi-intake-62
apply-syscoi-intake-62:
	python3 scripts/apply_syscoi_intake_62.py
