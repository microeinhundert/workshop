import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ownProcessId, PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Boolean, Deferred, Duration, Effect, FileSystem, Function, Number, Option, Path, Schedule, Schema, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { DevServerEntrySchema, entryFile, recordedLines } from '#src/features/site/api/dev-server-recording.ts';
import { forgetDevServerOnClose, isGroupRunning, isRunning, OVERLAY_CONFIG, reapLeftoverDevServers } from '#src/features/site/api/dev-server-registry.ts';

/**
 * How long a killed process group may take to be gone.
 */
const GONE_WITHIN = Duration.seconds(5);

/**
 * How long the started shell may take to print its grandchild before the case fails with a cause.
 */
const STARTUP_WITHIN = Duration.seconds(10);

/**
 * The id of a run that is gone: above the largest process id Linux (4194304) or macOS (99998) hands out, so no process
 * has it.
 */
const GONE_RUNNER = '2147483000';

/**
 * The port the case's dev server pretends to listen on, which only names its entry.
 */
const PORT = 1;

/**
 * The id a recorded entry names as its owner: the given one, or this process when none was given (the shell's parent).
 */
const ownerOf = Effect.fnUntraced(function* (owner: string) {
  if (String.isEmpty(owner)) {
    return yield* ownProcessId;
  }

  return Option.getOrElse(Number.parse(owner), Function.constant(0));
});

/**
 * What a started group runs and the port its command line names.
 */
interface StartOptions {
  readonly script?: string;
  readonly served?: number;
}

/**
 * Starts a process group the way `siteDevServer` starts the dev server (the command, whose spawn records the entry)
 * whose command line carries `name` and which holds a grandchild, as `vp dev` holds its workerd. The group is stopped
 * when the case's scope closes. `script` is what the shell runs as the command, which prints the grandchild's id.
 * Returns the folder of the entries, the group and the grandchild.
 */
const startedGroup = Effect.fnUntraced(function* (name: string, owner: string, options: StartOptions = {}) {
  const { script = 'sleep 300 & echo $!; wait', served = PORT } = options;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = yield* fileSystem.makeTempDirectoryScoped();
  const folder = path.join(parent, 'entries');
  const grandchild = yield* Deferred.make<number>();
  const ownerId = yield* ownerOf(owner);

  const location = {
    folder,
    owner: ownerId,
    port: PORT,
  };

  const command = ChildProcess.make('sh', ['-c', script, name, '--port', `${served}`], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const output = recordedLines(location, command).pipe(
    Stream.runForEach((line) => {
      return Deferred.succeed(grandchild, Option.getOrElse(Number.parse(line), Function.constant(0)));
    }),
    Effect.ignore,
  );

  yield* Effect.forkScoped(output);

  const grandchildId = yield* Deferred.await(grandchild).pipe(Effect.timeout(STARTUP_WITHIN));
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
 * A `node_modules` folder, in a temporary folder that goes with the case's scope.
 */
const modulesFolder = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = yield* fileSystem.makeTempDirectoryScoped();

  return path.join(parent, 'node_modules');
});

/**
 * What the leader of a group runs to leave a stand-in for workerd behind: the script links `binary` to the `node` on
 * the path, so the stand-in's command line starts with that path as workerd's does, starts it on a timer that keeps it
 * alive, prints its id and exits. A copy of `sleep` would not do: where coreutils is one multi-call binary that picks
 * its utility by the name it runs under (the Rust coreutils of Ubuntu 26.04), a copy named `workerd` exits at once.
 *
 * The leader links the binary itself and starts the stand-in alone in the background, so the background job is the
 * stand-in and the group holds nothing else once the leader is gone. Put in the background with the link (`… && ln … &&
 * workerd … &`), the job is a subshell of its own: dash replaces it with its last command, but the bash behind macOS's
 * `sh` keeps it waiting for workerd, with the leader's command line (`sh -c … site-overlay.config.ts --port 1`), so the
 * group still holds what reads as the dev server and is reaped as one, whatever runs workerd.
 */
const standIn = (binary: string) => {
  return `mkdir -p "$(dirname ${binary})" && ln -s "$(command -v node)" ${binary} || exit 1; ${binary} -e "setTimeout(() => {}, 300000)" & echo $!; exit 0`;
};

/**
 * Completes once the check says the target is gone, fails when it is still there after the limit.
 */
const gone = (running: Effect.Effect<boolean>) => {
  return running.pipe(Effect.filterOrFail(Boolean.not, Function.constant('alive')), Effect.retry(Schedule.spaced(Duration.millis(50))), Effect.timeout(GONE_WITHIN));
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Reaping the dev servers a killed run left behind', (it) => {
  it.effect('kills the whole process group of a run that is gone and forgets its entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder, grandchild, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER);

      const reaped = yield* reapLeftoverDevServers(folder);

      yield* gone(isGroupRunning(group));
      yield* gone(isRunning(grandchild));
      assert.deepStrictEqual(reaped, [group]);
      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, []);
    });
  });

  it.effect('leaves the dev servers of a run that is still alive', () => {
    return Effect.gen(function* () {
      const { folder, group } = yield* startedGroup(OVERLAY_CONFIG, '');

      const reaped = yield* reapLeftoverDevServers(folder);
      const running = yield* isGroupRunning(group);

      assert.deepStrictEqual(reaped, []);
      assert.isTrue(running);
    });
  });

  it.effect('leaves a process that is not a dev server, as when the id was reused', () => {
    return Effect.gen(function* () {
      const { folder, group } = yield* startedGroup('something-else', GONE_RUNNER);

      const reaped = yield* reapLeftoverDevServers(folder);
      const running = yield* isGroupRunning(group);

      assert.deepStrictEqual(reaped, []);
      assert.isTrue(running);
    });
  });

  it.effect('kills a group whose leader is gone while a member still runs the dev server', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const { folder, grandchild, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER, {
        script: 'sh -c "sleep 300; :" "$0" "$1" "$2" & echo $!; exit 0',
      });

      yield* gone(isRunning(group));
      const alive = yield* isGroupRunning(group);
      const reaped = yield* reapLeftoverDevServers(folder);

      yield* gone(isGroupRunning(group));
      yield* gone(isRunning(grandchild));
      assert.isTrue(alive);
      assert.deepStrictEqual(reaped, [group]);
      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, []);
    });
  });

  it.effect('kills a group whose leader is gone while only this repository’s workerd still holds it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const modules = yield* modulesFolder();

      const { folder, grandchild, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER, {
        script: standIn(path.join(modules, 'workerd', 'bin', 'workerd')),
      });

      yield* gone(isRunning(group));
      const alive = yield* isGroupRunning(group);
      const reaped = yield* reapLeftoverDevServers(folder, modules);

      yield* gone(isGroupRunning(group));
      yield* gone(isRunning(grandchild));
      assert.isTrue(alive);
      assert.deepStrictEqual(reaped, [group]);
      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, []);
    });
  });

  it.effect('leaves a group held by a process named workerd that is not under this repository’s modules', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const modules = yield* modulesFolder();
      const elsewhere = yield* modulesFolder();

      const { folder, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER, {
        script: standIn(path.join(elsewhere, 'workerd', 'bin', 'workerd')),
      });

      yield* gone(isRunning(group));
      const reaped = yield* reapLeftoverDevServers(folder, modules);
      const running = yield* isGroupRunning(group);

      assert.deepStrictEqual(reaped, []);
      assert.isTrue(running);
    });
  });

  it.effect('keeps sweeping when an entry vanishes between listing and reading', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { folder, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER);

      yield* fileSystem.symlink('/nonexistent/target', path.join(folder, '0.json'));
      const reaped = yield* reapLeftoverDevServers(folder);

      assert.deepStrictEqual(reaped, [group]);
    });
  });

  it.effect('leaves an entry that does not decode, which a run may be writing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.writeFileString(path.join(folder, '2.json'), '');
      const reaped = yield* reapLeftoverDevServers(folder);

      assert.deepStrictEqual(reaped, []);
      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, ['2.json']);
    });
  });

  it.effect('records the group at spawn: the id of the leader, which runs while the entry is read', () => {
    return Effect.gen(function* () {
      const { group } = yield* startedGroup(OVERLAY_CONFIG, '', {
        script: 'echo $$; sleep 300',
      });

      const leader = yield* isRunning(group);
      const members = yield* isGroupRunning(group);

      assert.isTrue(leader);
      assert.isTrue(members);
    });
  });

  it.effect('leaves no temporary file behind when it records the entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder } = yield* startedGroup(OVERLAY_CONFIG, '');

      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, [`1-${yield* ownProcessId}.json`]);
    });
  });

  it.effect('removes its own entry on close and leaves the entry of another run', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const own = path.join(folder, '1-4242.json');
      const other = path.join(folder, '2-4243.json');

      yield* fileSystem.writeFileString(own, '{"group":5,"owner":4242}');
      yield* fileSystem.writeFileString(other, '{"group":6,"owner":4243}');
      yield* Effect.scoped(forgetDevServerOnClose(own, 4242));
      yield* Effect.scoped(forgetDevServerOnClose(other, 4242));

      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, ['2-4243.json']);
    });
  });

  it.effect('names this process, which runs, as the owner of the entries it records', () => {
    return Effect.gen(function* () {
      const id = yield* ownProcessId;
      const running = yield* isRunning(id);

      assert.isAbove(id, 0);
      assert.isTrue(running);
    });
  });

  it.effect('leaves a group that runs the overlay configuration on another port, as when its id was recycled', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const { folder, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER, {
        served: 4000,
      });

      const reaped = yield* reapLeftoverDevServers(folder);
      const running = yield* isGroupRunning(group);
      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(reaped, []);
      assert.isTrue(running);
      assert.deepStrictEqual(remaining, []);
    });
  });

  it.effect('keeps sweeping when an entry cannot be read', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { folder, group } = yield* startedGroup(OVERLAY_CONFIG, GONE_RUNNER);

      yield* fileSystem.makeDirectory(path.join(folder, '0-1.json'));
      const reaped = yield* reapLeftoverDevServers(folder);

      assert.deepStrictEqual(reaped, [group]);
    });
  });

  it.effect('does nothing without a folder of entries', () => {
    return Effect.gen(function* () {
      const reaped = yield* reapLeftoverDevServers('/nonexistent/entries');

      assert.deepStrictEqual(reaped, []);
    });
  });
});
