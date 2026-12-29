// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

/**
 * `@microeinhundert/workspace-checks/testing`: what a test of a Check needs, each module named once: a staged git
 * repository in a temporary folder, and runs of one Check or of a repository's configuration over it.
 */

export { type FileTree, type LinkTree, type RepositoryExtras, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

export { type ConfigRunOptions, runCheck, runConfig } from '#src/features/testing/lib/test-runs.ts';

export { RepositoryUnprepared } from '#src/features/testing/lib/testing-failures.ts';
