import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { inRealTime } from '@microeinhundert/test-kit';
import { fileSha256 } from '@microeinhundert/updates/installing';
import { Array, Effect, FileSystem, MutableRef, Option, Path, Stream } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import type { StageInstall } from '#src/features/install/model/stage-install.ts';
import { failureOf, failureTag, freshLauncher, INSTALL_PLATFORM, kindsOf, offer, opened, receivedOf, retriedAfter, statesToEnd, tamper, type TestLauncher } from '#tests/helpers/install-runs.ts';
import { type PackagedStage, packagedStage } from '#tests/helpers/packaged-stage.ts';
import { type ArchiveManner, FIRST_PART } from '#tests/helpers/stage-server.ts';

/**
 * Waits until some of the archive has arrived.
 */
const someArrived = ({ changes }: StageInstall['Service']) => {
  return changes.pipe(
    Stream.filter(InstallState.guards.Downloading),
    Stream.takeUntil(({ received }) => {
      return received >= FIRST_PART;
    }),
    Stream.runDrain,
    inRealTime('the first part of the download'),
  );
};

/**
 * The file in the launcher's folder that a stage's archive arrives in.
 */
const arrivingFile = Effect.fnUntraced(function* ({ folder }: TestLauncher, { file }: PackagedStage) {
  const path = yield* Path.Path;
  const sha256 = yield* fileSha256(file);

  return path.join(folder, 'stage', 'archives', sha256);
});

/**
 * A launcher that was closed in the middle of a download, whose server serves whole answers again.
 */
const closedMidway = Effect.gen(function* () {
  const launcher = yield* freshLauncher;
  const stage = yield* packagedStage();

  yield* offer(launcher, stage);
  MutableRef.set(launcher.server.manner, 'silent');
  yield* opened(launcher, someArrived);
  MutableRef.set(launcher.server.manner, 'serves');

  return {
    launcher,
    stage,
  };
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Going on with a download', (it) => {
  it.effect('asks for the rest alone after the Launcher was closed', () => {
    return Effect.gen(function* () {
      const { launcher } = yield* closedMidway;
      const states = yield* opened(launcher, statesToEnd);

      deepStrictEqual(MutableRef.get(launcher.server.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
      assertSome(Array.head(receivedOf(states)), FIRST_PART);
      assertNone(failureOf(states));
    });
  });

  it.effect('begins again where the server knows no ranges', () => {
    return Effect.gen(function* () {
      const { launcher } = yield* closedMidway;

      MutableRef.set(launcher.server.manner, 'unranged');
      const states = yield* opened(launcher, statesToEnd);

      assert.strictEqual(MutableRef.get(launcher.server.asked).length, 2);
      assertNone(failureOf(states));
    });
  });

  it.effect('asks for nothing where the whole archive is there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { launcher, stage } = yield* closedMidway;
      const arriving = yield* arrivingFile(launcher, stage);

      yield* fileSystem.copyFile(stage.file, arriving);
      const states = yield* opened(launcher, statesToEnd);

      assert.strictEqual(MutableRef.get(launcher.server.asked).length, 1);
      assertNone(failureOf(states));
    });
  });

  it.effect.each<{
    readonly manner: ArchiveManner;
  }>([{ manner: 'breaks' }, { manner: 'ends' }])('keeps what arrived where the answer $manner early, and goes on from there on retry', ({ manner }) => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      MutableRef.set(launcher.server.manner, manner);

      const { failed, retried } = yield* retriedAfter(
        launcher,
        Effect.sync(() => {
          MutableRef.set(launcher.server.manner, 'serves');
        }),
      );

      assertSome(failureTag(failed), 'SourceUnreachable');
      assertNone(failureOf(retried));
      deepStrictEqual(MutableRef.get(launcher.server.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
    });
  });

  it.effect('refuses more bytes than the list names, and keeps none of them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();
      const arriving = yield* arrivingFile(launcher, stage);

      yield* offer(launcher, stage);
      tamper(launcher, (bytes) => {
        return Uint8Array.from([...bytes, 0]);
      });
      const states = yield* opened(launcher, statesToEnd);
      const isKept = yield* fileSystem.exists(arriving);

      // It stops at the first byte too many, long before the hash is asked.
      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Failed']);
      assertSome(failureTag(states), 'ArchiveDamaged');
      assert.isFalse(isKept);
    });
  });

  it.effect('begins again where more is here than the archive has', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { launcher, stage } = yield* closedMidway;
      const arriving = yield* arrivingFile(launcher, stage);
      const archive = yield* fileSystem.readFile(stage.file);

      yield* fileSystem.writeFile(arriving, Uint8Array.from([...archive, 0]));
      const states = yield* opened(launcher, statesToEnd);

      deepStrictEqual(MutableRef.get(launcher.server.asked), [Option.none(), Option.none()]);
      assertNone(failureOf(states));
    });
  });

  it.effect('clears the archive of another Version', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { launcher, stage } = yield* closedMidway;
      const superseded = yield* arrivingFile(launcher, stage);
      const wasKept = yield* fileSystem.exists(superseded);

      const next = yield* packagedStage({
        version: '1.1.0',
      });

      yield* offer(launcher, next);
      MutableRef.set(launcher.server.manner, 'ends');
      yield* opened(launcher, statesToEnd);
      const isKept = yield* fileSystem.exists(superseded);

      assert.isTrue(wasKept);
      assert.isFalse(isKept);
    });
  });
});
