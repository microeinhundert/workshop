import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ownProcessId, PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, FileSystem, Layer, Path, PlatformError, Predicate, Ref } from 'effect';
import { ChildProcess } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';

/**
 * The checkout Claude reads beside the workspace; these tests read no file of it.
 */
const CHECKOUT = '/checkout';

/**
 * The process id of a process that has ended, so no live run can own it.
 */
const endedProcessId = Effect.gen(function* () {
  const run = yield* runProcess(
    ChildProcess.make('node', ['-e', ''], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return run.pid;
});

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})('The spec workspace', (it) => {
  it.effect('gives each acquisition a folder of its own, so one release leaves the other alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const outer = yield* Effect.scoped(
        Effect.gen(function* () {
          const first = yield* specWorkspace(CHECKOUT);
          const inner = yield* Effect.scoped(specWorkspace(CHECKOUT));
          const stillThere = yield* fileSystem.exists(first.folder);

          return {
            first,
            inner,
            stillThere,
          };
        }),
      );

      assert.notStrictEqual(outer.first.folder, outer.inner.folder);
      assert.notStrictEqual(outer.first.folder, outer.inner.folder);
      assert.isTrue(outer.stillThere);
    });
  });

  it.effect('removes its folder when the scope closes, whether the run ends well or fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const made = yield* Ref.make<readonly string[]>([]);

      /**
       * Opens a workspace, notes its folder and ends the scope with the given ending.
       */
      const specWorkspaceOf = Effect.fnUntraced(
        function* (ending: Effect.Effect<void, string>) {
          const workspace = yield* specWorkspace(CHECKOUT);

          yield* Ref.update(made, Array.append(workspace.folder));

          return yield* ending;
        },
        Effect.scoped,
        Effect.exit,
      );

      yield* specWorkspaceOf(Effect.void);
      yield* specWorkspaceOf(Effect.fail('the run failed'));

      const folders = yield* Ref.get(made);

      const exists = yield* Effect.forEach(folders, fileSystem.exists, {
        concurrency: 1,
      });

      assert.lengthOf(folders, 2);
      assert.deepStrictEqual(exists, [false, false]);
    });
  });

  it.effect('logs a folder it could not remove and lets the run end as it would have', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const kept = yield* Ref.make<readonly string[]>([]);

      const stuck = FileSystem.FileSystem.of({
        ...fileSystem,
        remove: (path) => {
          return Ref.update(kept, Array.append(path)).pipe(
            Effect.andThen(
              Effect.fail(
                PlatformError.systemError({
                  _tag: 'PermissionDenied',
                  method: 'remove',
                  module: 'FileSystem',
                }),
              ),
            ),
          );
        },
      });

      const exit = yield* Effect.scoped(specWorkspace(CHECKOUT)).pipe(Effect.provideService(FileSystem.FileSystem, stuck), Effect.exit);
      const lines = yield* TestConsole.logLines;

      // The folder the stuck file system could not remove is the test's own to remove, with the real one: left behind
      // it would pile up in `generated-specs` with every run of the suite.
      const folders = yield* Ref.get(kept);

      yield* Effect.forEach(
        folders,
        (folder) => {
          return fileSystem.remove(folder, {
            force: true,
            recursive: true,
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.isTrue(Exit.isSuccess(exit));
      assert.isTrue(
        Array.some(lines, (line) => {
          return Predicate.hasProperty(line, 'message') && line.message === 'spec_workspace_not_removed';
        }),
      );
      assert.lengthOf(folders, 1);
    });
  });

  it.effect('removes the folders of runs that were killed before the sweep, and leaves those of live runs and other entries', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const live = yield* specWorkspace(CHECKOUT);
      const generated = path.dirname(live.folder);
      const ended = yield* endedProcessId;
      const own = yield* ownProcessId;

      const killed = path.join(generated, `run-${ended}-killed`);
      const legacy = path.join(generated, 'run-legacy');
      const impossible = path.join(generated, 'run-0-of-no-process');
      const running = path.join(generated, `run-${own}-running`);
      const other = path.join(generated, `kept-${ended}`);

      yield* Effect.forEach(
        [killed, legacy, impossible, running, other],
        (folder) => {
          return fileSystem.makeDirectory(path.join(folder, 'inner'), {
            recursive: true,
          });
        },
        {
          concurrency: 1,
        },
      );

      const fresh = yield* Effect.scoped(specWorkspace(CHECKOUT));

      const present = yield* Effect.forEach([killed, legacy, impossible, running, other, live.folder, fresh.folder], fileSystem.exists, {
        concurrency: 1,
      });

      yield* Effect.forEach(
        [running, other],
        (folder) => {
          return fileSystem.remove(folder, {
            force: true,
            recursive: true,
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(present, [false, false, false, true, true, true, false]);
    });
  });
});
