import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Path } from 'effect';
import { Url } from 'effect/http';

import { isCodeFreeFolder, strayCodeFolders, workspacePackages } from '#tooling/workspace-layout.ts';

layer(NodeServices.layer)('Workspace layout', (it) => {
  it.each(['src', 'tests', 'scripts', 'tooling', 'coverage', 'dist', 'node_modules', '.turbo'])('lets the %s folder hold code', (entry) => {
    assert.isFalse(isCodeFreeFolder(entry));
  });

  it.each(['testing', 'lib', 'docs'])('keeps code out of a %s folder', (entry) => {
    assert.isTrue(isCodeFreeFolder(entry));
  });

  it.effect('keeps the TypeScript modules of every workspace package in its src, tests, scripts or tooling folder', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const url = yield* Effect.fromResult(Url.fromString('../../../..', import.meta.url));
      const repository = yield* path.fromFileUrl(url);
      const workspaces = yield* workspacePackages(repository);

      const stray = yield* Effect.forEach(
        workspaces,
        (workspace) => {
          return strayCodeFolders(repository, workspace);
        },
        {
          concurrency: 'unbounded',
        },
      );

      assert.isNotEmpty(workspaces);
      assert.deepStrictEqual(Array.flatten(stray), []);
    });
  });
});
