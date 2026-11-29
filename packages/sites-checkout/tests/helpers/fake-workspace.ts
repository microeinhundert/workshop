import { type FileTree, temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, type Schema } from 'effect';

import { runTool } from '#src/shared/api/tool-run.ts';

/**
 * A manifest's fields.
 */
interface Manifest {
  readonly [key: string]: Schema.Json;
}

/**
 * The files of a workspace with three packages: `@studio/alpha`, which depends on `@studio/beta` at runtime and on
 * `@studio/gamma` only for development, `@studio/beta`, and `@studio/gamma`.
 */
const WORKSPACE_FILES: FileTree = {
  'packages/alpha/.gitignore': 'dist/\n',
  'packages/alpha/dist/build.js': 'built\n',
  'packages/alpha/index.js': 'export const alpha = 1;\n',
  'packages/alpha/lib/nested.js': 'export const nested = 1;\n',
  'packages/alpha/package.json': {
    dependencies: {
      '@studio/beta': '*',
    },
    devDependencies: {
      '@studio/gamma': '*',
    },
    name: '@studio/alpha',
    scripts: {
      test: 'vp test',
    },
    type: 'module',
  },
  'packages/beta/package.json': {
    name: '@studio/beta',
  },
  'packages/gamma/package.json': {
    name: '@studio/gamma',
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

  const repository = yield* temporaryDirectory({
    ...WORKSPACE_FILES,
    'packages/alpha/stale.js': 'stale\n',
  });

  yield* runTool({
    args: ['init', '--quiet'],
    cwd: repository,
    tool: 'git',
  });

  yield* runTool({
    args: ['add', 'packages/alpha/index.js', 'packages/alpha/stale.js'],
    cwd: repository,
    tool: 'git',
  });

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
