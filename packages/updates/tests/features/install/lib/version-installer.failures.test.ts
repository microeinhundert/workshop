import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { ByteSize, Duration, Effect, FileSystem, MutableRef, Option, Path, String } from 'effect';
import { Url } from 'effect/http';

import { DiskFull } from '#src/features/install/model/install-failures.ts';
import { createSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import { Platform } from '#src/features/version-list/model/version.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { describedIn, freshApp, listOtherwise, offer, opened, openedToEnd, retriedAfter } from '#tests/helpers/install-runs.ts';
import { failureOf, failureTag, kindsOf, statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer, VIEWER_PROTOCOL } from '#tests/helpers/packaged-viewer.ts';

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
})('Failing to install a Version', (it) => {
  it.effect('says that it knows no source', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;

      MutableRef.set(app.source, Option.none());

      const { installed, states } = yield* openedToEnd(app);

      assertSome(failureTag(states), 'SourceUnknown');
      assertNone(installed);
    });
  });

  it.effect('says that it cannot reach a source nobody serves', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      // Nothing listens on the first port of a machine.
      const nowhere = yield* Effect.fromResult(Url.fromString('http://127.0.0.1:1/list.json'));

      const source = yield* Effect.fromOption(MutableRef.get(app.source));

      MutableRef.set(
        app.source,
        Option.some({
          ...source,
          list: nowhere,
        }),
      );
      const states = yield* opened(app, statesToEnd);

      assertSome(failureTag(states), 'SourceUnreachable');
    });
  });

  it.effect('installs on retry what an attempt before could not reach', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      const { failed, retried } = yield* retriedAfter(app, offer(app, viewer));

      assertSome(failureTag(failed), 'SourceUnreachable');
      assertNone(failureOf(retried));
    });
  });

  it.effect('attempts once more alone where retry is asked for several times', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      yield* listOtherwise(app, {
        sha256: NO_SHA256,
      });
      yield* opened(app, (install) => {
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

      assert.strictEqual(MutableRef.get(app.server.asked).length, 2);
    });
  });

  it.effect('does nothing on retry once a Version is installed', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);

      const after = yield* opened(app, (install) => {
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
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      const others = {
        ...app,
        keyFile: `${app.keyFile}-other`,
      };

      yield* createSigningKey(others.keyFile);
      yield* offer(others, viewer);
      const states = yield* opened(app, statesToEnd);

      assertSome(failureTag(states), 'VersionListUntrusted');
      deepStrictEqual(MutableRef.get(app.server.asked), []);
    });
  });

  it.effect('uses nothing of a file that is no signed list', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;

      MutableRef.set(app.server.files, {
        '/list.json': new TextEncoder().encode('<html></html>'),
      });
      const states = yield* opened(app, statesToEnd);

      assertSome(failureTag(states), 'VersionListUntrusted');
    });
  });

  it.effect.each([
    {
      platform: Platform.make('plan9-mips'),
    },
    {
      protocol: VIEWER_PROTOCOL + 1,
    },
  ])('finds no Version that fits among those for %j', (answers) => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer(answers);

      yield* offer(app, viewer);
      const states = yield* opened(app, statesToEnd);

      assertSome(failureTag(states), 'VersionMissing');
      deepStrictEqual(MutableRef.get(app.server.asked), []);
    });
  });

  it.effect('throws away an archive that is not the one the list names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      // The archive itself is sound, so nothing but its hash tells the two apart.
      yield* offer(app, viewer);
      yield* listOtherwise(app, {
        sha256: NO_SHA256,
      });
      const states = yield* opened(app, statesToEnd);
      const archives = yield* fileSystem.readDirectory(path.join(app.folder, 'archives'));

      assertSome(failureTag(states), 'ArchiveDamaged');
      deepStrictEqual(archives, []);
    });
  });

  it.effect('asks for the room the download and the unpacked Version need before it downloads', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();
      const { size } = yield* fileSystem.stat(viewer.file);
      const free = ByteSize.toNumberUnsafe(size);

      yield* offer(app, viewer);
      MutableRef.set(app.free, free);
      const states = yield* opened(app, statesToEnd);
      const { unpackedSize } = yield* describedIn(app);

      assertSome(
        failureOf(states),
        DiskFull.make({
          missing: unpackedSize,
        }),
      );
      deepStrictEqual(MutableRef.get(app.server.asked), []);
    });
  });
});
