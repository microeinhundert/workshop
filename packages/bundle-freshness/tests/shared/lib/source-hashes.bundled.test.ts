import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path, Struct } from 'effect';

import { bundledSources } from '#src/shared/lib/source-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * A kit's own sources and the workspace packages its build bundles, as the kit tells the guard of them.
 */
const KIT: BundleConfig = {
  buildAdvice: 'so run the build.',
  bundledWorkspaces: ['@microeinhundert/effect-kit', '@microeinhundert/git', '@microeinhundert/example-kit-parser', '@microeinhundert/kit-foundation', '@microeinhundert/workspaces'],
  entry: 'dist/cli.mjs',
  noBuildVariable: 'KIT_TEST_NO_BUILD',
  ownSources: ['src', 'package.json'],
};

/**
 * A repository whose kit sits in a project folder beside its shell parser, with the Effect helpers, git, the kits'
 * foundation and the workspace reader among the shared packages, and one more workspace the kit does not bundle.
 */
const REPOSITORY = {
  'package.json': {
    workspaces: ['packages/*', 'projects/*/packages/*'],
  },
  'packages/effect-kit/package.json': {
    name: '@microeinhundert/effect-kit',
  },
  'packages/git/package.json': {
    name: '@microeinhundert/git',
  },
  'packages/kit-foundation/package.json': {
    name: '@microeinhundert/kit-foundation',
  },
  'packages/test-kit/package.json': {
    name: '@microeinhundert/test-kit',
  },
  'packages/workspaces/package.json': {
    name: '@microeinhundert/workspaces',
  },
  'projects/atlas/packages/kit/package.json': {
    name: '@microeinhundert/example-kit',
  },
  'projects/atlas/packages/parser/package.json': {
    name: '@microeinhundert/example-kit-parser',
  },
};

layer(NodeServices.layer)('Bundled sources', (it) => {
  it.effect('are the package’s own sources and the src/ of each workspace package it bundles, wherever that sits', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory(REPOSITORY);

      const sources = yield* bundledSources(path.join(root, 'projects', 'atlas', 'packages', 'kit'), KIT);

      assert.deepStrictEqual(sources, [...KIT.ownSources, '../../../../packages/effect-kit/src', '../../../../packages/git/src', '../../../../packages/kit-foundation/src', '../../../../packages/workspaces/src', '../parser/src']);
    });
  });

  it.effect('fail, naming the package, when a workspace package the build bundles is not in the repository', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory(Struct.omit(REPOSITORY, ['projects/atlas/packages/parser/package.json']));

      const failure = yield* Effect.flip(bundledSources(path.join(root, 'projects', 'atlas', 'packages', 'kit'), KIT));

      assert.strictEqual(failure._tag, 'BundledWorkspaceMissing');
      assert.include(failure.message, '@microeinhundert/example-kit-parser');
    });
  });
});
