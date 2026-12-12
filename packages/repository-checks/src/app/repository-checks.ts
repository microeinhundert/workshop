import type { Check, CheckConstructor } from '@microeinhundert/workspace-checks';
import { Array, Result } from 'effect';

import { PRIMITIVE_MAP_CONSTRUCTOR } from '#src/features/agents/lib/primitive-map-constructor.ts';
import { COMPONENT_BLOCKS_CONSTRUCTOR } from '#src/features/docs/lib/component-blocks-constructor.ts';
import { SECTION_CITATIONS_CONSTRUCTOR } from '#src/features/docs/lib/section-citations-constructor.ts';
import { SPACED_YIELDS_CONSTRUCTOR } from '#src/features/docs/lib/spaced-yields-constructor.ts';
import { CI_CALLER_PERMISSIONS_CONSTRUCTOR, CI_COVERS_CHECK_CONSTRUCTOR, PINNED_ACTIONS_CONSTRUCTOR, SAVED_CACHE_KEYS_CONSTRUCTOR } from '#src/features/workflows/lib/workflow-check-constructors.ts';
import { COVERAGE_SCRIPTS_CONSTRUCTOR } from '#src/features/workspace/lib/coverage-scripts-constructor.ts';
import { EXPORT_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/export-targets-constructor.ts';
import { GLOB_COPIES_CONSTRUCTOR } from '#src/features/workspace/lib/glob-copies-constructor.ts';
import { README_HEADINGS_CONSTRUCTOR } from '#src/features/workspace/lib/readme-headings-constructor.ts';
import { RELEASE_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/release-targets-constructor.ts';
import { WILDCARD_EXPORTS_CONSTRUCTOR } from '#src/features/workspace/lib/wildcard-exports-constructor.ts';
import { WORKSPACE_READMES_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-readmes-constructor.ts';

/**
 * `@microeinhundert/repository-checks`: this repository's own Checks, each built with `checkConstructor` of
 * `@microeinhundert/workspace-checks`, and the constructors that build them.
 */

export { PRIMITIVE_MAP_CONSTRUCTOR } from '#src/features/agents/lib/primitive-map-constructor.ts';

export { COMPONENT_BLOCKS_CONSTRUCTOR } from '#src/features/docs/lib/component-blocks-constructor.ts';

export { SECTION_CITATIONS_CONSTRUCTOR } from '#src/features/docs/lib/section-citations-constructor.ts';

export { SPACED_YIELDS_CONSTRUCTOR } from '#src/features/docs/lib/spaced-yields-constructor.ts';

export { CI_CALLER_PERMISSIONS_CONSTRUCTOR, CI_COVERS_CHECK_CONSTRUCTOR, PINNED_ACTIONS_CONSTRUCTOR, SAVED_CACHE_KEYS_CONSTRUCTOR } from '#src/features/workflows/lib/workflow-check-constructors.ts';

export { COVERAGE_SCRIPTS_CONSTRUCTOR } from '#src/features/workspace/lib/coverage-scripts-constructor.ts';

export { EXPORT_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/export-targets-constructor.ts';

export { GLOB_COPIES_CONSTRUCTOR } from '#src/features/workspace/lib/glob-copies-constructor.ts';

export { README_HEADINGS_CONSTRUCTOR } from '#src/features/workspace/lib/readme-headings-constructor.ts';

export { RELEASE_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/release-targets-constructor.ts';

export { WILDCARD_EXPORTS_CONSTRUCTOR } from '#src/features/workspace/lib/wildcard-exports-constructor.ts';

export { WORKSPACE_READMES_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-readmes-constructor.ts';

/**
 * The constructors of this repository's own Checks, in the order the root configuration places their Checks.
 */
const CONSTRUCTORS: readonly CheckConstructor[] = [
  PRIMITIVE_MAP_CONSTRUCTOR,
  COVERAGE_SCRIPTS_CONSTRUCTOR,
  CI_COVERS_CHECK_CONSTRUCTOR,
  PINNED_ACTIONS_CONSTRUCTOR,
  SAVED_CACHE_KEYS_CONSTRUCTOR,
  CI_CALLER_PERMISSIONS_CONSTRUCTOR,
  GLOB_COPIES_CONSTRUCTOR,
  RELEASE_TARGETS_CONSTRUCTOR,
  COMPONENT_BLOCKS_CONSTRUCTOR,
  SPACED_YIELDS_CONSTRUCTOR,
  SECTION_CITATIONS_CONSTRUCTOR,
  WILDCARD_EXPORTS_CONSTRUCTOR,
  EXPORT_TARGETS_CONSTRUCTOR,
  WORKSPACE_READMES_CONSTRUCTOR,
  README_HEADINGS_CONSTRUCTOR,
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
