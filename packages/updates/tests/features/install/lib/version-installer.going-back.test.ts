import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, MutableRef, Option } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { freshApp, offeredUpdate, opened, openedToEnd } from '#tests/helpers/install-runs.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { updateKindsOf, updateNow, updatesToReady, updatesToRest } from '#tests/helpers/update-states.ts';
import { pathIn } from '#tests/helpers/viewer-folders.ts';
import { NEWER, offerNumber, openedToLook, openedToReady, openedToStart, readyToUpdate } from '#tests/helpers/viewer-histories.ts';
import { startViewer } from '#tests/helpers/viewer-starts.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Going back from a Version that does not start', (it) => {
  it.effect('starts the one before it in the same start, of which nothing is known, and says so', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app, first, newer } = yield* offeredUpdate;
      const history = yield* pathIn(app, 'history.json');
      const hasHistory = yield* fileSystem.exists(history);

      const seen = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* updatesToReady(install);

          const started = yield* startViewer(install, {
            [newer.version]: 'fails',
          });

          const states = yield* statesToEnd(install);

          return {
            shown: Array.last(states),
            started,
            update: yield* updateNow(install),
          };
        }),
      );

      assert.isFalse(hasHistory);
      deepStrictEqual(seen.started, [newer.version, first.version]);
      assertSome(
        seen.shown,
        InstallState.cases.Installed.make({
          version: first.version,
        }),
      );
      assertSome(
        seen.update,
        UpdateState.cases.SetAside.make({
          inUse: first.version,
          version: newer.version,
        }),
      );
      deepStrictEqual(MutableRef.get(app.refused), [newer.version]);
    });
  });

  it.effect('goes back to the newest one that has worked, past one that was never started', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      // The first one works before the newer one arrives, which is never started: a still newer one comes before that.
      yield* opened(app, (install) => {
        return Effect.andThen(statesToEnd(install), startViewer(install));
      });
      yield* openedToReady(app);
      yield* offerNumber(app, '1.2.0');
      yield* openedToReady(app);

      const started = yield* opened(app, (install) => {
        return Effect.andThen(
          statesToEnd(install),
          startViewer(install, {
            '1.2.0': 'fails',
          }),
        );
      });

      const later = yield* openedToStart(app, 'works');

      deepStrictEqual(started, ['1.2.0', '1.0.0']);
      deepStrictEqual(later.started, ['1.0.0']);
    });
  });

  it.effect('never starts or fetches it again, and takes a newer one', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      yield* openedToStart(app, 'fails');
      MutableRef.set(app.server.asked, []);
      const looks = yield* opened(app, updatesToRest);
      const again = yield* openedToStart(app, 'works');
      const asked = MutableRef.get(app.server.asked);

      yield* offerNumber(app, '1.2.0');
      yield* openedToReady(app);
      const later = yield* openedToStart(app, 'works');

      deepStrictEqual(updateKindsOf(looks), ['Checking', 'Idle']);
      deepStrictEqual(asked, []);
      deepStrictEqual(again.started, ['1.0.0']);
      deepStrictEqual(later.started, ['1.2.0']);
    });
  });

  it.effect('says that a Version was set aside until the next start', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;

      const { after, before } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          yield* startViewer(install, {
            [NEWER]: 'fails',
          });
          const told = yield* updateNow(install);

          yield* startViewer(install);

          return {
            after: yield* updateNow(install),
            before: told,
          };
        }),
      );

      assert.isTrue(Option.exists(before, UpdateState.guards.SetAside));
      assert.isFalse(Option.exists(after, UpdateState.guards.SetAside));
    });
  });

  it.effect('says no more of it after a restart', () => {
    return Effect.gen(function* () {
      const { app } = yield* readyToUpdate;
      const { update } = yield* openedToStart(app, 'fails');
      const later = yield* openedToLook(app);

      assert.isTrue(Option.exists(update, UpdateState.guards.SetAside));
      assert.isFalse(Option.exists(later.update, UpdateState.guards.SetAside));
    });
  });

  it.effect('never refuses one that has worked, of which nothing more is written down', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* readyToUpdate;
      const history = yield* pathIn(app, 'history.json');

      yield* openedToStart(app, 'works');
      const before = yield* fileSystem.readFileString(history);
      const { next, started } = yield* openedToStart(app, 'fails');
      const after = yield* fileSystem.readFileString(history);

      assert.strictEqual(after, before);
      deepStrictEqual(started, [NEWER]);
      assertSome(next, NEWER);
      deepStrictEqual(MutableRef.get(app.refused), []);
    });
  });

  it.effect('starts the only Version there is again, never fetches it again, and leaves it for a newer one', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;

      yield* offerNumber(app, NEWER);
      yield* openedToEnd(app);
      const first = yield* openedToStart(app, 'fails');
      const second = yield* openedToStart(app, 'fails');

      yield* offerNumber(app, '1.2.0');
      yield* openedToReady(app);
      const later = yield* openedToStart(app, 'works');

      deepStrictEqual([first.started, second.started], [[NEWER], [NEWER]]);
      assert.isFalse(Option.exists(first.update, UpdateState.guards.SetAside));
      deepStrictEqual(MutableRef.get(app.refused), [NEWER]);
      deepStrictEqual(later.started, ['1.2.0']);
      assert.strictEqual(MutableRef.get(app.server.asked).length, 2);
    });
  });

  it.effect('takes the only Version back where it works after all', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;

      yield* offerNumber(app, NEWER);
      yield* openedToEnd(app);
      yield* openedToStart(app, 'fails');
      yield* openedToStart(app, 'works');
      yield* openedToStart(app, 'fails');

      deepStrictEqual(MutableRef.get(app.refused), [NEWER]);
    });
  });
});
