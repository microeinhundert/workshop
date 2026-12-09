import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { Changesets, type VersionRequest } from '#src/shared/api/changesets.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * A repository of two workspaces sharing `.changeset/`: widgets, whose `version` script writes the version it was run
 * at into `VERSION`, and gadgets, which depends on widgets' 1.x; three pending changesets, one of them empty.
 */
export const CHANGESETS_REPOSITORY: FileTree = {
  '.changeset/brave-cats.md': unindent`
    ---
    '@acme/widgets': minor
    ---

    Widgets spin.
  `,
  '.changeset/calm-dogs.md': unindent`
    ---
    '@acme/gadgets': patch
    ---

    Gadgets click.
  `,
  '.changeset/config.json': {
    access: 'public',
    baseBranch: 'main',
    changelog: '@changesets/changelog-git',
    commit: false,
    format: false,
    updateInternalDependencies: 'patch',
  },
  '.changeset/quiet-owls.md': unindent`
    ---
    ---

    Nothing to release.
  `,
  '.changeset/README.md': 'Changesets of the repository.\n',
  // npm's lockfile, by which Changesets tells an npm repository's workspaces.
  'package-lock.json': {
    lockfileVersion: 3,
    name: 'root',
    packages: {},
    requires: true,
  },
  'package.json': {
    name: 'root',
    private: true,
    workspaces: ['packages/*'],
  },
  'packages/gadgets/package.json': {
    dependencies: {
      '@acme/widgets': '^1.0.0',
    },
    name: '@acme/gadgets',
    version: '2.0.0',
  },
  'packages/widgets/package.json': {
    name: '@acme/widgets',
    scripts: {
      version: 'node stamp.mjs',
    },
    version: '1.0.0',
  },
  'packages/widgets/stamp.mjs': "import { writeFileSync } from 'node:fs';\n\nwriteFileSync('VERSION', process.env.npm_package_version);\n",
};

/**
 * A git repository of the given files, committed on `main`, as a release pull request is built from.
 */
export const committedRepository = Effect.fn('committedRepository')(function* (files: FileTree) {
  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);

  yield* git(root, ['init', '--quiet']);
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Start']);

  return root;
});

/**
 * The pending changesets of the given ids in the repository, read by the live service.
 */
export const pendingOf = Effect.fn('pendingOf')(function* (root: string, ids: readonly string[]) {
  const service = yield* Changesets.make;
  const pending = yield* service.pending(root);

  return Array.filter(pending, (changeset) => {
    return Array.contains(ids, changeset.id);
  });
});

/**
 * A request to version the given changesets, outside a prerelease train.
 */
export const stableRequest = (changesets: readonly PendingChangeset[]): VersionRequest => {
  return {
    changesets,
    prerelease: Option.none(),
  };
};

/**
 * Whether each of the files below the root exists.
 */
export const existing = Effect.fn('existing')(function* (root: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.exists(path.join(root, file));
    },
    {
      concurrency: 1,
    },
  );
});
