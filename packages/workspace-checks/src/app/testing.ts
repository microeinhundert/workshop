/**
 * `@microeinhundert/workspace-checks/testing`: what a test of a Check needs, each module named once: a staged git
 * repository in a temporary folder, and runs of one Check or of a repository's configuration over it.
 */

export { type ConfigRunOptions, runCheck, runConfig } from '#src/features/testing/lib/check-runs.ts';

export { type FileTree, type LinkTree, type RepositoryExtras, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

export { RepositoryUnprepared } from '#src/features/testing/lib/testing-failures.ts';
