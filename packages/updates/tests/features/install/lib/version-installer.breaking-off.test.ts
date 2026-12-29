import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, MutableRef, Option } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { offeredUpdate, opened } from '#tests/helpers/install-runs.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { updateNow, updatesToReady } from '#tests/helpers/update-states.ts';
import { pathIn, untilOnlyLeft } from '#tests/helpers/viewer-folders.ts';
import { NEWER, openedToLook, openedToStart, readyToUpdate } from '#tests/helpers/viewer-histories.ts';
import { startViewer, whileStarted } from '#tests/helpers/viewer-starts.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Breaking a start of a Version off', (it) => {
  it.effect('says nothing of it once, and refuses it twice in a row, a restart between them too', () => {
    return Effect.gen(function* () {
      const { app, first } = yield* readyToUpdate;
      const once = yield* openedToStart(app, 'breaks-off');
      const refusedOnce = MutableRef.get(app.refused);
      const twice = yield* openedToStart(app, 'breaks-off');

      assertSome(once.next, NEWER);
      deepStrictEqual(refusedOnce, []);
      // Whoever ended the start wants no other one, so the older Version is there for the next.
      deepStrictEqual(twice.started, [NEWER]);
      assertSome(twice.next, first.version);
      assert.isTrue(Option.exists(twice.update, UpdateState.guards.SetAside));
    });
  });

  it.effect('says nothing of it at all once it has worked', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      yield* openedToStart(app, 'breaks-off');
      yield* openedToStart(app, 'works');
      yield* openedToStart(app, 'breaks-off');
      const { next } = yield* openedToStart(app, 'breaks-off');

      assertSome(next, NEWER);
    });
  });

  it.effect.each([
    {
      ending: Effect.interrupt,
      name: 'is cancelled',
    },
    {
      ending: Effect.die(new Error('The app is at fault.')),
      name: 'crashes in the app',
    },
  ])('starts nothing after a start that $name, whatever was said of it before', ({ ending }) => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;
      const started = MutableRef.make<readonly string[]>([]);

      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          const viewer = yield* Effect.flatMap(install.starter, Effect.fromOption);

          yield* viewer
            .run(({ begun, failed, version }) => {
              MutableRef.update(started, Array.append<string>(version));

              return begun.pipe(Effect.andThen(failed), Effect.andThen(ending));
            })
            .pipe(Effect.exit);
        }),
      );

      deepStrictEqual(MutableRef.get(started), [NEWER]);
      deepStrictEqual(MutableRef.get(app.refused), [NEWER]);
    });
  });

  it.effect('lets go of a Version whose start throws, so that it can be removed later', () => {
    return Effect.gen(function* () {
      const { app, first } = yield* readyToUpdate;

      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          const viewer = yield* Effect.flatMap(install.starter, Effect.fromOption);

          yield* viewer
            .run<void, never, never>(() => {
              throw new Error('The app is at fault.');
            })
            .pipe(Effect.exit);
          yield* startViewer(install, {
            [NEWER]: 'fails',
          });
          yield* untilOnlyLeft(app, [first.version]);
        }),
      );
    });
  });

  it.effect('counts a start that is cancelled', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      yield* openedToStart(app, 'breaks-off');

      const { cancelled, update } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);

          return {
            cancelled: yield* whileStarted(install, 'breaks-off', Effect.succeed),
            update: yield* updateNow(install),
          };
        }),
      );

      assert.strictEqual(cancelled, NEWER);
      assert.isTrue(Option.exists(update, UpdateState.guards.SetAside));
    });
  });

  it.effect('finds the starts whose end an app never saw, and says at the opening what it set aside', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app, first, newer } = yield* readyToUpdate;
      const file = yield* pathIn(app, 'history.json');

      yield* openedToStart(app, 'breaks-off');

      // What an app leaves behind that was killed in the middle of the second start.
      const killed = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);

          return yield* whileStarted(install, 'breaks-off', () => {
            return fileSystem.readFileString(file);
          });
        }),
      );

      MutableRef.set(app.refused, []);
      yield* fileSystem.writeFileString(file, killed);
      const { shown, update } = yield* openedToLook(app);

      assertSome(
        shown,
        InstallState.cases.Installed.make({
          version: first.version,
        }),
      );
      assertSome(
        update,
        UpdateState.cases.SetAside.make({
          inUse: first.version,
          version: newer.version,
        }),
      );
      deepStrictEqual(MutableRef.get(app.refused), [newer.version]);
    });
  });

  it.effect('counts no start that never began, and leaves an update ready after it', () => {
    return Effect.gen(function* () {
      const { app, newer } = yield* offeredUpdate;

      const update = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* updatesToReady(install);

          yield* Effect.repeat(
            startViewer(install, {
              [newer.version]: 'never-begins',
            }),
            {
              times: 2,
            },
          );

          return yield* updateNow(install);
        }),
      );

      assertSome(
        update,
        UpdateState.cases.Ready.make({
          version: newer.version,
        }),
      );
      deepStrictEqual(MutableRef.get(app.refused), []);
    });
  });
});
