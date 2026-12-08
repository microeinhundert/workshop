import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { CHANGESETS_REPOSITORY, committedRepository } from '#tests/helpers/changesets-repository.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * The repository the Projects release from.
 */
const REPOSITORY_URL = 'git+https://github.com/acme/widgets.git';

/**
 * The widgets Project: its npm package, whose tests never reach the package.
 */
export const WIDGETS_PROJECT: ReleaseConfigInput = {
  ...VALID_CONFIG,
  name: 'widgets',
  targets: [
    {
      ignore: ['tests/**'],
      kind: 'npm',
      workspace: '@acme/widgets',
    },
  ],
};

/**
 * The gadgets Project: its npm package, which ships with widgets, whose tests it ignores too.
 */
export const GADGETS_PROJECT: ReleaseConfigInput = {
  ...VALID_CONFIG,
  name: 'gadgets',
  targets: [
    {
      ignore: ['tests/**'],
      kind: 'npm',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * The workspaces' files beside their configurations.
 */
const WORKSPACE_FILES: FileTree = {
  'packages/gadgets/package.json': {
    dependencies: {
      '@acme/widgets': '^1.0.0',
    },
    devDependencies: {
      '@acme/tester': '*',
    },
    name: '@acme/gadgets',
    repository: REPOSITORY_URL,
    version: '2.0.0',
  },
  'packages/tester/index.ts': 'export const test = 1;\n',
  'packages/tester/package.json': {
    name: '@acme/tester',
    private: true,
    version: '0.0.0',
  },
  'packages/widgets/package.json': {
    name: '@acme/widgets',
    repository: REPOSITORY_URL,
    version: '1.0.0',
  },
};

/**
 * A repository of three workspaces sharing `.changeset/`, with no pending changeset: widgets and gadgets, each a
 * Project configured in its own folder, gadgets depending on widgets' 1.x, and a test helper only gadgets'
 * `devDependencies` name, which no Project ships. The given files are added or replace, and each Project's
 * configuration can be given.
 */
export const checkedRepository = Effect.fn('checkedRepository')(function* (files: FileTree = {}, widgets: ReleaseConfigInput = WIDGETS_PROJECT, gadgets: ReleaseConfigInput = GADGETS_PROJECT) {
  return yield* committedRepository({
    '.changeset/config.json': CHANGESETS_REPOSITORY['.changeset/config.json'] ?? {},
    'package-lock.json': CHANGESETS_REPOSITORY['package-lock.json'] ?? {},
    'package.json': CHANGESETS_REPOSITORY['package.json'] ?? {},
    ...WORKSPACE_FILES,
    'packages/gadgets/release.config.ts': yield* configModuleText(gadgets),
    'packages/gadgets/src/index.ts': 'export const gadget = 1;\n',
    'packages/widgets/release.config.ts': yield* configModuleText(widgets),
    'packages/widgets/src/index.ts': 'export const widget = 1;\n',
    'packages/widgets/tests/index.test.ts': 'export {};\n',
    ...files,
  });
});

/**
 * Commits a change on a new branch, `change`, off the checked-out commit, as a pull request does: the given files
 * written, the given paths deleted.
 */
export const commitChange = Effect.fn('commitChange')(function* (root: string, files: FileTree, deleted: readonly string[] = []) {
  yield* git(root, ['switch', '--quiet', '--create', 'change']);
  yield* writeFiles(root, files).pipe(Effect.orDie);

  if (Array.isReadonlyArrayNonEmpty(deleted)) {
    yield* git(root, ['rm', '--quiet', '--', ...deleted]);
  }

  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Change']);
});

/**
 * A changeset bumping the given package by a patch.
 */
export const patchChangeset = (name: string) => {
  return `---\n'${name}': patch\n---\n\nA change.\n`;
};

/**
 * An empty changeset, written by `changeset add --empty`.
 */
export const EMPTY_CHANGESET = '---\n---\n\nNothing to release.\n';
