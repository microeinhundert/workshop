import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber, FileSystem, type Layer, MutableRef, Option, Path, Stream, Struct } from 'effect';

import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import { createSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { freshApp, offer, offeredUpdate, opened, openedToEnd, tamper, type TestApp, unplug } from '#tests/helpers/install-runs.ts';
import { failureOf, kindsOf, statesToEnd } from '#tests/helpers/install-states.ts';
import { type PackagedViewer, packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { updateNow, updatesToReady, updatesToRest } from '#tests/helpers/update-states.ts';
import { FIRST_PART } from '#tests/helpers/version-server.ts';

/**
 * What goes wrong for an app whose source offers a newer Version.
 */
interface Trouble {
  readonly failure: InstallFailure['_tag'];
  readonly spoil: (app: TestApp, newer: PackagedViewer) => Effect.Effect<void, never, Layer.Success<typeof INSTALL_PLATFORM>>;
  readonly what: string;
}

/**
 * Offers the newer Version in a list signed with a key the app does not trust.
 */
const spoilList = Effect.fnUntraced(function* (app: TestApp, newer: PackagedViewer) {
  const otherKey = `${app.keyFile}-other`;

  yield* createSigningKey(otherKey);
  yield* offer(app, newer, otherKey);
}, Effect.orDie);

/**
 * What can go wrong between the look for a newer Version and its place among the installed ones.
 */
const TROUBLES: readonly Trouble[] = [
  {
    failure: 'SourceUnreachable',
    spoil: (app) => {
      return Effect.orDie(unplug(app));
    },
    what: 'there is no network',
  },
  {
    failure: 'VersionListUntrusted',
    spoil: spoilList,
    what: 'the list is not to be trusted',
  },
  {
    failure: 'ArchiveDamaged',
    spoil: (app) => {
      return Effect.sync(() => {
        // As many bytes as the list names, so that only the hash tells.
        tamper(app, (bytes) => {
          return bytes.toReversed();
        });
      });
    },
    what: 'another archive of the same size arrives',
  },
  {
    failure: 'SourceUnreachable',
    spoil: ({ server }) => {
      return Effect.sync(() => {
        MutableRef.set(server.manner, 'breaks');
      });
    },
    what: 'the download breaks off',
  },
  {
    failure: 'DiskFull',
    spoil: ({ free }) => {
      return Effect.sync(() => {
        MutableRef.set(free, 1);
      });
    },
    what: 'the disk has no room for a second Version',
  },
];

/**
 * An app that was closed in the middle of the download of an update, whose server serves whole answers again.
 */
const closedMidway = Effect.gen(function* () {
  const update = yield* offeredUpdate;
  const { server } = update.app;

  MutableRef.set(server.manner, 'silent');
  yield* opened(update.app, ({ updates }) => {
    return updates.pipe(
      Stream.filter(UpdateState.guards.Downloading),
      Stream.takeUntil(({ received }) => {
        return received >= FIRST_PART;
      }),
      Stream.runDrain,
      inRealTime('the first part of the update'),
    );
  });
  MutableRef.set(server.manner, 'serves');

  return update;
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Failing to update an installed Version', (it) => {
  it.effect.each(TROUBLES)('leaves the installed Version usable and tells the owner alone where $what', ({ failure, spoil }) => {
    return Effect.gen(function* () {
      const { app, first, newer } = yield* offeredUpdate;

      yield* spoil(app, newer);

      const { installed, states, updates } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          const looks = yield* updatesToRest(install);

          return {
            installed: yield* install.takeNewest,
            states: yield* statesToEnd(install),
            updates: looks,
          };
        }),
      );

      const told = Array.map(MutableRef.get(app.updateFailures), ({ _tag }) => {
        return _tag;
      });

      assertSome(installed, first);
      deepStrictEqual(kindsOf(states), ['Installed']);
      assertSome(Array.last(updates), UpdateState.cases.Idle.make({}));
      deepStrictEqual(told, [failure]);
      deepStrictEqual(MutableRef.get(app.failures), []);
    });
  });

  it.effect('goes on with the download of an update after the app was closed', () => {
    return Effect.gen(function* () {
      const { app } = yield* closedMidway;
      const updates = yield* opened(app, updatesToReady);

      const resumed = Array.findFirst(updates, UpdateState.guards.Downloading);

      deepStrictEqual(MutableRef.get(app.server.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
      assertSome(Option.map(resumed, Struct.get('received')), FIRST_PART);
    });
  });

  it.effect('installs from the download of an update where the installed Version is gone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app, first } = yield* closedMidway;

      yield* fileSystem.remove(first.executable);
      const { states } = yield* openedToEnd(app);

      assertNone(failureOf(states));
      deepStrictEqual(MutableRef.get(app.server.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
    });
  });

  it.effect('removes what an interrupted update has unpacked, and its download once nothing newer is listed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { app } = yield* closedMidway;
      const viewer = yield* packagedViewer();

      yield* fileSystem.makeDirectory(path.join(app.folder, 'unpacking', 'content'), {
        recursive: true,
      });
      yield* offer(app, viewer);

      const { atRest, found } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          // Followed from the start, since a look may end while the folder is read.
          const looking = yield* Effect.forkChild(updatesToRest(install));

          yield* statesToEnd(install);
          const onceFound = yield* fileSystem.readDirectory(app.folder);

          yield* Fiber.join(looking);

          return {
            atRest: yield* fileSystem.readDirectory(app.folder),
            found: onceFound,
          };
        }),
      );

      assert.notInclude(found, 'unpacking');
      deepStrictEqual(atRest, ['versions']);
    });
  });

  it.effect('keeps the download of an update while the source cannot be reached', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* closedMidway;

      yield* unplug(app);
      yield* opened(app, updatesToRest);
      const left = yield* fileSystem.readDirectory(app.folder);

      assert.sameMembers(left, ['archives', 'versions']);
    });
  });

  it.effect('looks for no update while no Version is installed', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;

      const shown = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);

          return yield* updateNow(install);
        }),
      );

      assertSome(shown, UpdateState.cases.Idle.make({}));
      deepStrictEqual(MutableRef.get(app.updateFailures), []);
    });
  });
});
