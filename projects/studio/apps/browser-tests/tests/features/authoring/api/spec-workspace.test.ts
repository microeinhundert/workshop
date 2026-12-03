import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect, Exit, FileSystem, Layer, PlatformError, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

import { specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})('The spec workspace', (it) => {
  it.effect('gives each acquisition a folder of its own, so one release leaves the other alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const outer = yield* Effect.scoped(
        Effect.gen(function* () {
          const first = yield* specWorkspace;
          const inner = yield* Effect.scoped(specWorkspace);
          const stillThere = yield* fileSystem.exists(first.folder);

          return {
            first,
            inner,
            stillThere,
          };
        }),
      );

      assert.notStrictEqual(outer.first.folder, outer.inner.folder);
      assert.notStrictEqual(outer.first.packagePath, outer.inner.packagePath);
      assert.isTrue(outer.stillThere);
    });
  });

  it.effect('logs a folder it could not remove and lets the run end as it would have', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const stuck = FileSystem.make({
        ...fileSystem,
        remove: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'remove',
              module: 'FileSystem',
            }),
          );
        },
      });

      const exit = yield* Effect.scoped(specWorkspace).pipe(Effect.provideService(FileSystem.FileSystem, stuck), Effect.exit);
      const lines = yield* TestConsole.logLines;

      assert.isTrue(Exit.isSuccess(exit));
      assert.isTrue(
        Array.some(lines, (line) => {
          return Predicate.hasProperty(line, 'message') && line.message === 'spec_workspace_not_removed';
        }),
      );
    });
  });
});
