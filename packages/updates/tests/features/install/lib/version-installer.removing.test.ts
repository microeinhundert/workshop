import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem } from 'effect';

import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { opened, unplug } from '#tests/helpers/install-runs.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { updatesToReady } from '#tests/helpers/update-states.ts';
import { pathIn, untilOnlyLeft, viewersOf, watchedFileSystem } from '#tests/helpers/viewer-folders.ts';
import { NEWER, offerNumber, openedToLook, openedToReady, openedToStart, readyToUpdate } from '#tests/helpers/viewer-histories.ts';
import { startViewer, whileStarted } from '#tests/helpers/viewer-starts.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Removing old Versions', (it) => {
  it.effect('removes the older ones once a newer one works', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          yield* startViewer(install);
          yield* untilOnlyLeft(app, [NEWER]);
        }),
      );
    });
  });

  it.effect('removes nothing for a newer one that has not worked', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;
      const { looksOf, watching } = yield* watchedFileSystem(app);

      // The newer one is broken off twice and so refused, and the older one works from then on.
      const looks = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);

          yield* Effect.repeat(
            startViewer(install, {
              [NEWER]: 'breaks-off',
            }),
            {
              times: 3,
            },
          );

          return yield* looksOf(3);
        }),
      ).pipe(Effect.provideService(FileSystem.FileSystem, watching));

      deepStrictEqual(looks, [['1.0.0', NEWER], ['1.0.0', NEWER], ['1.0.0']]);
    });
  });

  it.effect('removes one that did not start once the one before it works again', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          yield* startViewer(install, {
            [NEWER]: 'fails',
          });
          yield* untilOnlyLeft(app, ['1.0.0']);
        }),
      );
    });
  });

  it.effect('leaves the folder of one that runs, and removes it the next time one works', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      yield* openedToStart(app, 'breaks-off');
      yield* openedToStart(app, 'breaks-off');
      yield* offerNumber(app, '1.2.0');

      const left = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);

          // The oldest one starts, and a newer one arrives and works beside it: the one between them goes, and comes
          // after the oldest one in the order they are removed in.
          const beside = yield* whileStarted(
            install,
            'breaks-off',
            Effect.fnUntraced(function* () {
              yield* updatesToReady(install);
              yield* startViewer(install);
              yield* untilOnlyLeft(app, ['1.0.0', '1.2.0']);

              return yield* viewersOf(app);
            }),
          );

          yield* startViewer(install);
          yield* untilOnlyLeft(app, ['1.2.0']);

          return beside;
        }),
      );

      deepStrictEqual(left, ['1.0.0', '1.2.0']);
    });
  });

  it.effect('leaves a newer one that has not been started, and what is no Version', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const other = yield* pathIn(app, 'versions', 'notes');

      yield* fileSystem.makeDirectory(other);
      yield* offerNumber(app, '1.2.0');

      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          const viewer = yield* Effect.flatMap(install.starter, Effect.fromOption);

          // The next one arrives while this one starts.
          yield* viewer.run(
            Effect.fnUntraced(function* ({ begun, working }) {
              yield* begun;
              yield* updatesToReady(install);
              yield* working;
            }),
          );
          yield* untilOnlyLeft(app, [NEWER, '1.2.0', 'notes']);
        }),
      );
    });
  });

  it.effect('leaves a copy that a person made of one where it is, also under a name that is a number too', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const old = yield* pathIn(app, 'versions', '1.0.0');
      const copy = yield* pathIn(app, 'versions', '1.0.0-copy');

      yield* fileSystem.copy(old, copy);
      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          yield* startViewer(install);
          yield* untilOnlyLeft(app, ['1.0.0-copy', NEWER]);
        }),
      );
    });
  });

  it.effect.each([
    {
      name: `${NEWER} copy`,
    },
    {
      name: `${NEWER}-copy`,
    },
  ])('neither starts nor removes a whole Version that stands beside them as $name, nor any other file', ({ name }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const newer = yield* pathIn(app, 'versions', NEWER);
      const copy = yield* pathIn(app, 'versions', name);
      const settings = yield* pathIn(app, 'versions', '.DS_Store');

      // Nothing puts the newer one back in its place.
      yield* unplug(app);
      yield* fileSystem.rename(newer, copy);
      yield* fileSystem.writeFileString(settings, 'of the Finder');
      const { looksOf, watching } = yield* watchedFileSystem(app);

      const { looks, started } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          const once = yield* startViewer(install);
          const twice = yield* startViewer(install);

          return {
            looks: yield* looksOf(3),
            started: [once, twice],
          };
        }),
      ).pipe(Effect.provideService(FileSystem.FileSystem, watching));

      deepStrictEqual(started, [['1.0.0'], ['1.0.0']]);
      deepStrictEqual(looks, Array.replicate(['.DS_Store', '1.0.0', name], 3));
    });
  });

  it.effect('removes nothing where it cannot keep which one works', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const history = yield* pathIn(app, 'history.json');

      // A folder in the place of the file, which nothing can be written into.
      yield* fileSystem.makeDirectory(history);
      const { looksOf, watching } = yield* watchedFileSystem(app);

      const looks = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          yield* Effect.repeat(startViewer(install), {
            times: 1,
          });

          return yield* looksOf(3);
        }),
      ).pipe(Effect.provideService(FileSystem.FileSystem, watching));

      deepStrictEqual(looks, [
        ['1.0.0', NEWER],
        ['1.0.0', NEWER],
        ['1.0.0', NEWER],
      ]);
    });
  });

  it.effect('finishes a removal that was interrupted at the next opening', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const removing = yield* pathIn(app, 'removing');
      const old = yield* pathIn(app, 'versions', '1.0.0');
      const leaving = yield* pathIn(app, 'removing', '1.0.0');

      yield* fileSystem.makeDirectory(removing);
      yield* fileSystem.rename(old, leaving);
      yield* openedToLook(app);
      const isLeft = yield* fileSystem.exists(removing);

      assert.isFalse(isLeft);
    });
  });

  it.effect('keeps the one that works where the source offers nothing newer', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          yield* startViewer(install);
          yield* untilOnlyLeft(app, [NEWER]);
          yield* startViewer(install);
        }),
      );
      const { started } = yield* openedToStart(app, 'works');

      yield* offerNumber(app, '1.2.0');
      yield* openedToReady(app);

      const left = yield* viewersOf(app);

      deepStrictEqual(started, [NEWER]);
      deepStrictEqual(left, [NEWER, '1.2.0']);
    });
  });
});
