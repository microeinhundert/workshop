import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { ByteSize, Duration, Effect, FileSystem, MutableRef, Option, Path, String } from 'effect';
import { Url } from 'effect/http';

import { createSigningKey } from '#src/features/install/lib/release-signing.ts';
import { DiskFull } from '#src/features/install/model/install-failures.ts';
import { StagePlatform } from '#src/features/install/model/stage-release.ts';
import { describedIn, failureOf, failureTag, freshLauncher, INSTALL_PLATFORM, kindsOf, listOtherwise, offer, opened, openedToEnd, retriedAfter, statesToEnd } from '#tests/helpers/install-runs.ts';
import { packagedStage } from '#tests/helpers/packaged-stage.ts';

/**
 * A SHA-256 that no archive of a test has.
 */
const NO_SHA256 = String.repeat('0', 64);

/**
 * How long nothing has to happen before a test takes it that nothing does.
 */
const SETTLED = Duration.millis(200);

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Failing to install the Stage', (it) => {
  it.effect('says that it knows no source', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;

      MutableRef.set(launcher.source, Option.none());

      const { installed, states } = yield* openedToEnd(launcher);

      assertSome(failureTag(states), 'SourceUnknown');
      assertNone(installed);
    });
  });

  it.effect('says that it cannot reach a source nobody serves', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      // Nothing listens on the first port of a machine.
      const nowhere = yield* Effect.fromResult(Url.fromString('http://127.0.0.1:1/list.json'));

      const source = yield* Effect.fromOption(MutableRef.get(launcher.source));

      MutableRef.set(
        launcher.source,
        Option.some({
          ...source,
          list: nowhere,
        }),
      );
      const states = yield* opened(launcher, statesToEnd);

      assertSome(failureTag(states), 'SourceUnreachable');
    });
  });

  it.effect('installs on retry what an attempt before could not reach', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      const { failed, retried } = yield* retriedAfter(launcher, offer(launcher, stage));

      assertSome(failureTag(failed), 'SourceUnreachable');
      assertNone(failureOf(retried));
    });
  });

  it.effect('attempts once more alone where retry is asked for several times', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      yield* listOtherwise(launcher, {
        sha256: NO_SHA256,
      });
      yield* opened(launcher, (install) => {
        return Effect.gen(function* () {
          yield* statesToEnd(install);
          yield* Effect.replicateEffect(install.retry, 3, {
            concurrency: 'unbounded',
          });
          yield* statesToEnd(install);
          // Each attempt fails, so another one that nobody asked for would begin at once.
          yield* Effect.sleep(SETTLED);
        });
      });

      assert.strictEqual(MutableRef.get(launcher.server.asked).length, 2);
    });
  });

  it.effect('does nothing on retry once the Stage is installed', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);

      const after = yield* opened(launcher, (install) => {
        return Effect.gen(function* () {
          yield* statesToEnd(install);
          yield* install.retry;

          return yield* statesToEnd(install);
        });
      });

      deepStrictEqual(kindsOf(after), ['Installed']);
    });
  });

  it.effect('uses nothing of a list signed with another key', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();
      const otherKey = `${launcher.keyFile}-other`;

      yield* createSigningKey(otherKey);
      yield* offer(launcher, stage, otherKey);
      const states = yield* opened(launcher, statesToEnd);

      assertSome(failureTag(states), 'ReleasesUntrusted');
      deepStrictEqual(MutableRef.get(launcher.server.asked), []);
    });
  });

  it.effect('uses nothing of a file that is no signed list', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;

      MutableRef.set(launcher.server.files, {
        '/list.json': new TextEncoder().encode('<html></html>'),
      });
      const states = yield* opened(launcher, statesToEnd);

      assertSome(failureTag(states), 'ReleasesUntrusted');
    });
  });

  it.effect.each([
    {
      platform: StagePlatform.make('plan9-mips'),
    },
    {
      apiVersion: STAGE_API_VERSION + 1,
    },
  ])('finds no release that fits among those for %j', (answers) => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage(answers);

      yield* offer(launcher, stage);
      const states = yield* opened(launcher, statesToEnd);

      assertSome(failureTag(states), 'ReleaseMissing');
      deepStrictEqual(MutableRef.get(launcher.server.asked), []);
    });
  });

  it.effect('throws away an archive that is not the one the list names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      // The archive itself is sound, so nothing but its hash tells the two apart.
      yield* offer(launcher, stage);
      yield* listOtherwise(launcher, {
        sha256: NO_SHA256,
      });
      const states = yield* opened(launcher, statesToEnd);
      const archives = yield* fileSystem.readDirectory(path.join(launcher.folder, 'stage', 'archives'));

      assertSome(failureTag(states), 'ArchiveDamaged');
      deepStrictEqual(archives, []);
    });
  });

  it.effect('asks for the room the download and the unpacked Stage need before it downloads', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();
      const { size } = yield* fileSystem.stat(stage.file);
      const free = ByteSize.toNumberUnsafe(size);

      yield* offer(launcher, stage);
      MutableRef.set(launcher.free, free);
      const states = yield* opened(launcher, statesToEnd);
      const { unpackedSize } = yield* describedIn(launcher);

      assertSome(
        failureOf(states),
        DiskFull.make({
          missing: unpackedSize,
        }),
      );
      deepStrictEqual(MutableRef.get(launcher.server.asked), []);
    });
  });
});
