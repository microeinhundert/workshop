import { fixtureRepository } from '@microeinhundert/test-kit/shared/lib/fixture-repository.ts';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, type Schema } from 'effect';

/**
 * A manifest's fields.
 */
type Manifest = {
  readonly [Key in string]: Schema.Json;
};

/**
 * The files of a workspace with three packages: `@microeinhundert/alpha`, which depends on `@microeinhundert/beta` at
 * runtime and on `@microeinhundert/gamma` only for development, `@microeinhundert/beta`, and `@microeinhundert/gamma`.
 */
const WORKSPACE_FILES: FileTree = {
  'package.json': {
    name: 'repository',
    workspaces: ['packages/*'],
  },
  'packages/alpha/.gitignore': 'dist/\n',
  'packages/alpha/dist/build.js': 'built\n',
  'packages/alpha/index.js': 'export const alpha = 1;\n',
  'packages/alpha/lib/nested.js': 'export const nested = 1;\n',
  'packages/alpha/package.json': {
    dependencies: {
      '@microeinhundert/beta': '*',
    },
    devDependencies: {
      '@microeinhundert/gamma': '*',
    },
    name: '@microeinhundert/alpha',
    scripts: {
      test: 'vp test',
    },
    type: 'module',
  },
  'packages/beta/package.json': {
    name: '@microeinhundert/beta',
  },
  'packages/gamma/package.json': {
    name: '@microeinhundert/gamma',
  },
};

/**
 * A temporary Git repository, removed with the scope, holding the fake workspace: `packages/alpha/index.js` and
 * `lib/nested.js` are staged, `packages/alpha/stale.js` is staged but deleted from the working tree, and
 * `packages/alpha/dist/` is ignored.
 */
export const fakeWorkspace = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const repository = yield* fixtureRepository({
    files: {
      ...WORKSPACE_FILES,
      'packages/alpha/stale.js': 'stale\n',
    },
    git: 'init',
  });

  yield* git(repository, ['add', 'packages/alpha/index.js', 'packages/alpha/stale.js']);

  yield* fileSystem.remove(path.join(repository, 'packages/alpha/stale.js'));

  return repository;
});

/**
 * A temporary checkout of a Site, removed with the scope, with the given manifest and a hosting manifest.
 */
export const fakeCheckout = (manifest: Manifest) => {
  return temporaryDirectory({
    '.openai/hosting.json': '{}\n',
    'package.json': manifest,
  });
};

/**
 * A temporary directory, removed with the scope, with the given manifest but no hosting manifest.
 */
export const unhostedCheckout = (manifest: Manifest) => {
  return temporaryDirectory({
    'package.json': manifest,
  });
};
