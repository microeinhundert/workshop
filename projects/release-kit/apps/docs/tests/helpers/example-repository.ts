import { git } from '@microeinhundert/git/testing';
import { type FileTree, fixtureRepository, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, type Schema, Struct } from 'effect';
import { Url } from 'effect/http';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';
import { runExample } from '#tests/helpers/example-command.ts';

/**
 * The folder of the examples, relative to this module.
 */
const EXAMPLES = ['..', '..', 'examples'];

/**
 * The text of a file of `examples/`.
 */
export const exampleText = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, ...EXAMPLES, file));
});

/**
 * The `package.json` of a workspace of the repository, which npm publishes from `acme/widgets`.
 */
export const manifest = (name: string, version: string, more: Schema.JsonObject = {}) => {
  return Struct.assign(
    {
      name,
      repository: {
        type: 'git',
        url: 'git+https://github.com/acme/widgets.git',
      },
      type: 'module',
      version,
    },
    more,
  );
};

/**
 * The files the getting-started guide has written once release-kit is installed.
 */
const WIDGETS_REPOSITORY: FileTree = {
  '.changeset/config.json': '{ "baseBranch": "main" }\n',
  '.gitignore': 'node_modules\n',
  '.node-version': 'v26.0.0\n',
  'package-lock.json': {
    lockfileVersion: 3,
    name: 'acme',
    packages: {},
    requires: true,
  },
  'package.json': {
    name: 'acme',
    private: true,
    type: 'module',
    workspaces: ['packages/*'],
  },
  'packages/widgets/package.json': manifest('@acme/widgets', '1.3.0'),
};

/**
 * Commits every file of the repository.
 */
export const commitAll = Effect.fnUntraced(function* (root: string, message: string) {
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', message]);
});

/**
 * Installs release-kit and Changesets into the repository, as `npm install` leaves them.
 */
export const installKit = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const kit = yield* referenceGeneration.folder;
  const modules = path.join(root, 'node_modules');
  const manifestUrl = yield* Effect.fromResult(Url.fromString(import.meta.resolve('@changesets/cli/package.json')));
  const changesets = yield* path.fromFileUrl(manifestUrl);

  yield* Effect.forEach(
    ['@microeinhundert', '.bin'],
    (folder) => {
      return fileSystem.makeDirectory(path.join(modules, folder), {
        recursive: true,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* fileSystem.symlink(kit, path.join(modules, '@microeinhundert', 'release-kit'));
  yield* fileSystem.symlink(path.join(path.dirname(changesets), 'bin.js'), path.join(modules, '.bin', 'changeset'));
});

/**
 * The repository `acme/widgets` in a temporary folder with the given files beside those of the getting-started guide,
 * release-kit and its workflow in it and everything committed on `main`.
 */
export const exampleRepository = Effect.fnUntraced(function* (files: FileTree) {
  const root = yield* fixtureRepository({
    files: Struct.assign(WIDGETS_REPOSITORY, files),
    git: 'init',
  });

  yield* installKit(root);

  const { exitCode, printed } = yield* runExample(root, ['workflow']);

  if (exitCode !== 0) {
    return yield* Effect.die(`release-kit workflow exited with ${exitCode}: ${printed}`);
  }

  yield* commitAll(root, 'Start');

  return root;
});

/**
 * Commits the given files on a new branch, as a pull request does.
 */
export const branchWith = Effect.fnUntraced(function* (root: string, files: FileTree) {
  yield* git(root, ['switch', '--quiet', '--create', 'change']);
  yield* writeFiles(root, files);
  yield* commitAll(root, 'Change');
});
