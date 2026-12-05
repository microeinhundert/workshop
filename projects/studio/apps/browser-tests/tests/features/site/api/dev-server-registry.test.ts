import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Boolean, Deferred, Duration, Effect, FileSystem, Function, Number, Option, Path, Schedule, Schema, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { DevServerEntrySchema, entryFile, isRunning, OVERLAY_CONFIG, reapLeftoverDevServers, recordedCommand } from '#src/features/site/api/dev-server-registry.ts';

/**
 * How long a killed process group may take to be gone.
 */
const GONE_WITHIN = Duration.seconds(5);

/**
 * The id of a run that is gone: above the largest id Linux hands out, so no process has it.
 */
const GONE_RUNNER = '2147483000';

/**
 * The port the case's dev server pretends to listen on, which only names its entry.
 */
const PORT = 1;

/**
 * Starts a process group the way `siteDevServer` starts the dev server (a shell that records the entry, then becomes
 * the command) whose command line carries `name` and which holds a grandchild, as `vp dev` holds its workerd. The group
 * is stopped when the case's scope closes. Returns the folder of the entries, the group and the grandchild.
 */
const startedGroup = Effect.fnUntraced(function* (name: string, owner: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const parent = yield* fileSystem.makeTempDirectoryScoped();
  const folder = path.join(parent, 'entries');
  const grandchild = yield* Deferred.make<number>();

  const location = {
    folder,
    port: PORT,
  };

  const command = ChildProcess.make('sh', recordedCommand(location, ['sh', '-c', 'sleep 300 & echo $!; wait', name], owner), {
    forceKillAfter: Duration.seconds(1),
    stdin: 'ignore',
  });

  const output = childProcessSpawner.streamLines(command).pipe(
    Stream.runForEach((line) => {
      return Deferred.succeed(grandchild, Option.getOrElse(Number.parse(line), Function.constant(0)));
    }),
    Effect.ignore,
  );

  yield* Effect.forkScoped(output);

  const grandchildId = yield* Deferred.await(grandchild);
  const file = yield* entryFile(location);
  const text = yield* fileSystem.readFileString(file);
  const entry = yield* Schema.decodeEffect(DevServerEntrySchema)(text);

  return {
    folder,
    grandchild: grandchildId,
    group: entry.group,
  };
});

/**
 * Completes once the process or group is gone, fails when it is still there after the limit.
 */
const goneWithin = (id: number) => {
  return isRunning(id).pipe(Effect.filterOrFail(Boolean.not, Function.constant('alive')), Effect.retry(Schedule.spaced(Duration.millis(50))), Effect.timeout(GONE_WITHIN));
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Reaping the dev servers a killed run left behind', (it) => {
  it.effect('kills the whole process group of a run that is gone and forgets its entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder, grandchild, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER);

      const reaped = yield* reapLeftoverDevServers(folder);

      yield* goneWithin(-group);
      yield* goneWithin(grandchild);
      assert.deepStrictEqual(reaped, [group]);
      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, []);
    });
  });

  it.effect('leaves the dev servers of a run that is still alive', () => {
    return Effect.gen(function* () {
      const { folder, group } = yield* startedGroup(OVERLAY_CONFIG, '');

      const reaped = yield* reapLeftoverDevServers(folder);
      const running = yield* isRunning(-group);

      assert.deepStrictEqual(reaped, []);
      assert.isTrue(running);
    });
  });

  it.effect('leaves a process that is not a dev server, as when the id was reused', () => {
    return Effect.gen(function* () {
      const { folder, group } = yield* startedGroup('something-else', GONE_RUNNER);

      const reaped = yield* reapLeftoverDevServers(folder);
      const running = yield* isRunning(-group);

      assert.deepStrictEqual(reaped, []);
      assert.isTrue(running);
    });
  });

  it.effect('does nothing without a folder of entries', () => {
    return Effect.gen(function* () {
      const reaped = yield* reapLeftoverDevServers('/nonexistent/entries');

      assert.deepStrictEqual(reaped, []);
    });
  });
});
