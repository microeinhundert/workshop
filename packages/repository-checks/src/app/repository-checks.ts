import type { Check, CheckConstructor } from '@microeinhundert/workspace-checks';
import { Array, Result } from 'effect';

import { AGENT_NAMES_CONSTRUCTOR } from '#src/features/agents/lib/agent-names-constructor.ts';
import { INSTRUCTION_PATHS_CONSTRUCTOR } from '#src/features/agents/lib/instruction-paths-constructor.ts';
import { NESTED_INSTRUCTIONS_CONSTRUCTOR } from '#src/features/agents/lib/nested-instructions-constructor.ts';
import { OWNER_QUESTIONS_CONSTRUCTOR } from '#src/features/agents/lib/owner-questions-constructor.ts';
import { PRIMITIVE_MAP_CONSTRUCTOR } from '#src/features/agents/lib/primitive-map-constructor.ts';
import { REPEATED_SENTENCES_CONSTRUCTOR } from '#src/features/agents/lib/repeated-sentences-constructor.ts';
import { ADR_CITATIONS_CONSTRUCTOR } from '#src/features/docs/lib/adr-citations-constructor.ts';
import { ADR_NUMBERS_CONSTRUCTOR } from '#src/features/docs/lib/adr-numbers-constructor.ts';
import { COMPONENT_BLOCKS_CONSTRUCTOR } from '#src/features/docs/lib/component-blocks-constructor.ts';
import { DOCUMENT_LENGTH_CONSTRUCTOR } from '#src/features/docs/lib/document-length-constructor.ts';
import { LONG_LINES_CONSTRUCTOR } from '#src/features/docs/lib/long-lines-constructor.ts';
import { RULE_NAMES_CONSTRUCTOR } from '#src/features/docs/lib/rule-names-constructor.ts';
import { SECTION_CITATIONS_CONSTRUCTOR } from '#src/features/docs/lib/section-citations-constructor.ts';
import { SPACED_YIELDS_CONSTRUCTOR } from '#src/features/docs/lib/spaced-yields-constructor.ts';
import { CI_COVERS_CHECK_CONSTRUCTOR } from '#src/features/workflows/lib/ci-covers-check-constructor.ts';
import { PINNED_ACTIONS_CONSTRUCTOR } from '#src/features/workflows/lib/pinned-actions-constructor.ts';
import { SAVED_CACHE_KEYS_CONSTRUCTOR } from '#src/features/workflows/lib/saved-cache-keys-constructor.ts';
import { COMMAND_LINES_CONSTRUCTOR } from '#src/features/workspace/lib/command-lines-constructor.ts';
import { COVERAGE_SCRIPTS_CONSTRUCTOR } from '#src/features/workspace/lib/coverage-scripts-constructor.ts';
import { ES_MODULES_CONSTRUCTOR } from '#src/features/workspace/lib/es-modules-constructor.ts';
import { EXPORT_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/export-targets-constructor.ts';
import { GLOB_COPIES_CONSTRUCTOR } from '#src/features/workspace/lib/glob-copies-constructor.ts';
import { JSON_CONFIGURATION_CONSTRUCTOR } from '#src/features/workspace/lib/json-configuration-constructor.ts';
import { KIT_LAUNCHERS_CONSTRUCTOR } from '#src/features/workspace/lib/kit-launchers-constructor.ts';
import { LINT_OVERRIDES_CONSTRUCTOR } from '#src/features/workspace/lib/lint-overrides-constructor.ts';
import { PUBLISHED_REPOSITORY_CONSTRUCTOR } from '#src/features/workspace/lib/published-repository-constructor.ts';
import { REACT_DOCTOR_CONSTRUCTOR } from '#src/features/workspace/lib/react-doctor-constructor.ts';
import { README_HEADINGS_CONSTRUCTOR } from '#src/features/workspace/lib/readme-headings-constructor.ts';
import { RELEASE_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/release-targets-constructor.ts';
import { STALE_BUILDS_CONSTRUCTOR } from '#src/features/workspace/lib/stale-builds-constructor.ts';
import { STYLESHEET_COMMENTS_CONSTRUCTOR } from '#src/features/workspace/lib/stylesheet-comments-constructor.ts';
import { SUITES_APART_CONSTRUCTOR } from '#src/features/workspace/lib/suites-apart-constructor.ts';
import { SUPPRESSION_REASONS_CONSTRUCTOR } from '#src/features/workspace/lib/suppression-reasons-constructor.ts';
import { WILDCARD_EXPORTS_CONSTRUCTOR } from '#src/features/workspace/lib/wildcard-exports-constructor.ts';
import { WORKSPACE_BOUNDARIES_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-boundaries-constructor.ts';
import { WORKSPACE_READMES_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-readmes-constructor.ts';

/**
 * The constructors of this repository's own Checks, in the order the root configuration places their Checks.
 */
const CONSTRUCTORS: readonly CheckConstructor[] = [
  PRIMITIVE_MAP_CONSTRUCTOR,
  NESTED_INSTRUCTIONS_CONSTRUCTOR,
  REPEATED_SENTENCES_CONSTRUCTOR,
  INSTRUCTION_PATHS_CONSTRUCTOR,
  AGENT_NAMES_CONSTRUCTOR,
  OWNER_QUESTIONS_CONSTRUCTOR,
  COMMAND_LINES_CONSTRUCTOR,
  COVERAGE_SCRIPTS_CONSTRUCTOR,
  SUITES_APART_CONSTRUCTOR,
  STALE_BUILDS_CONSTRUCTOR,
  CI_COVERS_CHECK_CONSTRUCTOR,
  PINNED_ACTIONS_CONSTRUCTOR,
  SAVED_CACHE_KEYS_CONSTRUCTOR,
  GLOB_COPIES_CONSTRUCTOR,
  RELEASE_TARGETS_CONSTRUCTOR,
  PUBLISHED_REPOSITORY_CONSTRUCTOR,
  COMPONENT_BLOCKS_CONSTRUCTOR,
  SPACED_YIELDS_CONSTRUCTOR,
  SECTION_CITATIONS_CONSTRUCTOR,
  LONG_LINES_CONSTRUCTOR,
  DOCUMENT_LENGTH_CONSTRUCTOR,
  ADR_NUMBERS_CONSTRUCTOR,
  ADR_CITATIONS_CONSTRUCTOR,
  RULE_NAMES_CONSTRUCTOR,
  WORKSPACE_BOUNDARIES_CONSTRUCTOR,
  WILDCARD_EXPORTS_CONSTRUCTOR,
  EXPORT_TARGETS_CONSTRUCTOR,
  WORKSPACE_READMES_CONSTRUCTOR,
  README_HEADINGS_CONSTRUCTOR,
  ES_MODULES_CONSTRUCTOR,
  KIT_LAUNCHERS_CONSTRUCTOR,
  LINT_OVERRIDES_CONSTRUCTOR,
  REACT_DOCTOR_CONSTRUCTOR,
  SUPPRESSION_REASONS_CONSTRUCTOR,
  STYLESHEET_COMMENTS_CONSTRUCTOR,
  JSON_CONFIGURATION_CONSTRUCTOR,
];

/**
 * This repository's own Checks, which the root `workspace-checks.config.ts` places in its `checks` as Checks written in
 * code: each constructor's Check with its options, which have none to set, under the constructor's name. Building one
 * fails only on options that do not decode, which an empty set cannot be, so a failure is a defect of this package
 * and is thrown as the configuration loads, which reports it.
 */
export const REPOSITORY_CHECKS: readonly Check[] = Array.map(CONSTRUCTORS, (constructor) => {
  return Result.getOrThrow(constructor.requireCheck({}));
});
