import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Effect, FileSystem, MutableRef, Number, Option, Path, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { failureOf, freshLauncher, INSTALL_PLATFORM, kindsOf, offer, opened, openedToEnd, receivedOf, statesToEnd } from '#tests/helpers/install-runs.ts';
import { packagedStage } from '#tests/helpers/packaged-stage.ts';

/**
 * How far a whole download may be reported: once as it starts, once for each thousandth, and once at its end.
 */
const MOST_REPORTS = 1002;

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Installing the Stage', (it) => {
  it.effect('downloads, checks and unpacks the Stage on the first opening', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);

      const { installed, states } = yield* openedToEnd(launcher);

      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Installed']);
      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: stage.version,
        }),
      );
      assertSome(Option.map(installed, Struct.get('version')), stage.version);
    });
  });

  it.effect('installs a Stage whose program runs, with the modes and links of the archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);

      const { installed } = yield* openedToEnd(launcher);
      const { executable } = yield* Effect.fromOption(installed);

      const { stdout } = yield* runProcess(
        ChildProcess.make(executable, [], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
      );

      const link = yield* fileSystem.readLink(path.join(path.dirname(executable), '..', 'Current'));

      assert.strictEqual(stdout, '1.0.0\n');
      assert.strictEqual(link, 'MacOS/Stage');
    });
  });

  it.effect('reports the download as it grows, in a bounded number of steps', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      const states = yield* opened(launcher, statesToEnd);
      const { size } = yield* fileSystem.stat(stage.file);
      const received = receivedOf(states);

      assert.isAtMost(received.length, MOST_REPORTS);
      assertSome(Array.head(received), 0);
      assertSome(Array.last(received), ByteSize.toNumberUnsafe(size));
      assert.deepStrictEqual(received, Array.sort(received, Number.Order));
    });
  });

  it.effect('leaves neither the archive nor the unpacking folder behind', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      yield* opened(launcher, statesToEnd);
      const left = yield* fileSystem.readDirectory(path.join(launcher.folder, 'stage'));

      deepStrictEqual(left, ['versions']);
    });
  });

  it.effect('finds the Stage on a later opening without asking the network', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      yield* opened(launcher, statesToEnd);
      MutableRef.set(launcher.source, Option.none());

      const { installed, states } = yield* openedToEnd(launcher);

      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: stage.version,
        }),
      );
      assertSome(Option.map(installed, Struct.get('version')), stage.version);
      assert.strictEqual(MutableRef.get(launcher.server.asked).length, 1);
    });
  });

  it.effect('finds the Stage although other files lie among the installed ones', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      yield* opened(launcher, statesToEnd);
      yield* fileSystem.writeFileString(path.join(launcher.folder, 'stage', 'versions', '.DS_Store'), '');
      MutableRef.set(launcher.source, Option.none());
      const states = yield* opened(launcher, statesToEnd);

      assertNone(failureOf(states));
    });
  });

  it.effect('downloads the Stage again where its program is gone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);

      const { installed } = yield* openedToEnd(launcher);
      const { executable } = yield* Effect.fromOption(installed);

      yield* fileSystem.remove(executable);
      const states = yield* opened(launcher, statesToEnd);
      const isBack = yield* fileSystem.exists(executable);

      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Installed']);
      assert.isTrue(isBack);
    });
  });
});
