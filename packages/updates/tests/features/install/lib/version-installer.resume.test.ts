import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, MutableRef, Option, Path, Stream } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { freshApp, offer, opened, retriedAfter, tamper, type TestApp } from '#tests/helpers/install-runs.ts';
import { failureOf, failureTag, kindsOf, receivedOf, statesToEnd } from '#tests/helpers/install-states.ts';
import { type PackagedViewer, packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { type ArchiveManner, FIRST_PART } from '#tests/helpers/version-server.ts';

/**
 * Waits until some of the archive has arrived.
 */
const someArrived = ({ changes }: VersionInstall) => {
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
 * The file in the app's folder that a viewer's archive arrives in.
 */
const arrivingFile = Effect.fnUntraced(function* ({ folder }: TestApp, { file }: PackagedViewer) {
  const path = yield* Path.Path;
  const sha256 = yield* fileSha256(file);

  return path.join(folder, 'archives', sha256);
});

/**
 * An app that was closed in the middle of a download, whose server serves whole answers again.
 */
const closedMidway = Effect.gen(function* () {
  const app = yield* freshApp;
  const viewer = yield* packagedViewer();

  yield* offer(app, viewer);
  MutableRef.set(app.server.manner, 'silent');
  yield* opened(app, someArrived);
  MutableRef.set(app.server.manner, 'serves');

  return {
    app,
    viewer,
  };
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Going on with a download', (it) => {
  it.effect('asks for the rest alone after the app was closed', () => {
    return Effect.gen(function* () {
      const { app } = yield* closedMidway;
      const states = yield* opened(app, statesToEnd);

      deepStrictEqual(MutableRef.get(app.server.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
      assertSome(Array.head(receivedOf(states)), FIRST_PART);
      assertNone(failureOf(states));
    });
  });

  it.effect('begins again where the server knows no ranges', () => {
    return Effect.gen(function* () {
      const { app } = yield* closedMidway;

      MutableRef.set(app.server.manner, 'unranged');
      const states = yield* opened(app, statesToEnd);

      assert.strictEqual(MutableRef.get(app.server.asked).length, 2);
      assertNone(failureOf(states));
    });
  });

  it.effect('asks for nothing where the whole archive is there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app, viewer } = yield* closedMidway;
      const arriving = yield* arrivingFile(app, viewer);

      yield* fileSystem.copyFile(viewer.file, arriving);
      const states = yield* opened(app, statesToEnd);

      assert.strictEqual(MutableRef.get(app.server.asked).length, 1);
      assertNone(failureOf(states));
    });
  });

  it.effect.each<{
    readonly manner: ArchiveManner;
  }>([{ manner: 'breaks' }, { manner: 'ends' }])('keeps what arrived where the answer $manner early, and goes on from there on retry', ({ manner }) => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      MutableRef.set(app.server.manner, manner);

      const { failed, retried } = yield* retriedAfter(
        app,
        Effect.sync(() => {
          MutableRef.set(app.server.manner, 'serves');
        }),
      );

      assertSome(failureTag(failed), 'SourceUnreachable');
      assertNone(failureOf(retried));
      deepStrictEqual(MutableRef.get(app.server.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
    });
  });

  it.effect('refuses more bytes than the list names, and keeps none of them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();
      const arriving = yield* arrivingFile(app, viewer);

      yield* offer(app, viewer);
      tamper(app, (bytes) => {
        return Uint8Array.from([...bytes, 0]);
      });
      const states = yield* opened(app, statesToEnd);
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
      const { app, viewer } = yield* closedMidway;
      const arriving = yield* arrivingFile(app, viewer);
      const archive = yield* fileSystem.readFile(viewer.file);

      yield* fileSystem.writeFile(arriving, Uint8Array.from([...archive, 0]));
      const states = yield* opened(app, statesToEnd);

      deepStrictEqual(MutableRef.get(app.server.asked), [Option.none(), Option.none()]);
      assertNone(failureOf(states));
    });
  });

  it.effect('clears the archive of another Version', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app, viewer } = yield* closedMidway;
      const superseded = yield* arrivingFile(app, viewer);
      const wasKept = yield* fileSystem.exists(superseded);

      const next = yield* packagedViewer({
        version: '1.1.0',
      });

      yield* offer(app, next);
      MutableRef.set(app.server.manner, 'ends');
      yield* opened(app, statesToEnd);
      const isKept = yield* fileSystem.exists(superseded);

      assert.isTrue(wasKept);
      assert.isFalse(isKept);
    });
  });
});
