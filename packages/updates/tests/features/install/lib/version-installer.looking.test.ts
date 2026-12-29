import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Duration, Effect, MutableRef, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { UpdateState } from '#src/features/install/model/update-state.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { freshApp, offer, offeredUpdate, opened, tamper } from '#tests/helpers/install-runs.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { untilNextLook, updateKindsOf, updateNow, updatesToReady } from '#tests/helpers/update-states.ts';
import { FIRST_PART } from '#tests/helpers/version-server.ts';
import { startViewer } from '#tests/helpers/viewer-starts.ts';

/**
 * How long an app stays open between two looks for an update.
 */
const INTERVAL = Duration.hours(4);

/**
 * How long it waits after the source could not be reached.
 */
const PAUSE = Duration.minutes(15);

layer(INSTALL_PLATFORM)('Looking for an update again', (it) => {
  it.effect('takes hours after the opening that installed a Version, which has read the list', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      const newer = yield* packagedViewer({
        version: '1.1.0',
      });

      yield* offer(app, viewer);

      const { listings, updates } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          yield* untilNextLook(INTERVAL);
          const asked = MutableRef.get(app.server.listings);

          yield* offer(app, newer);
          yield* TestClock.adjust(INTERVAL);

          return {
            listings: asked,
            updates: yield* updatesToReady(install),
          };
        }),
      );

      assert.strictEqual(listings, 1);
      deepStrictEqual(updateKindsOf(updates).slice(-1), ['Ready']);
    });
  });

  it.effect('takes hours after a look that found nothing newer', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      yield* opened(app, () => {
        return Effect.gen(function* () {
          yield* untilNextLook(INTERVAL);
          yield* TestClock.adjust(INTERVAL);
          yield* untilNextLook(INTERVAL);
        });
      });

      assert.strictEqual(MutableRef.get(app.server.listings), 2);
    });
  });

  it.effect('takes minutes where the source broke off, and goes on where the download stopped', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      MutableRef.set(app.server.manner, 'breaks');
      yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* untilNextLook(PAUSE);
          MutableRef.set(app.server.manner, 'serves');
          yield* TestClock.adjust(PAUSE);
          yield* updatesToReady(install);
        }),
      );

      deepStrictEqual(MutableRef.get(app.server.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
    });
  });

  it.effect('takes hours where the archive is not the one the list names, which is fetched whole again', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      tamper(app, (bytes) => {
        return bytes.toReversed();
      });
      yield* opened(app, () => {
        return untilNextLook(INTERVAL);
      });

      assert.strictEqual(MutableRef.get(app.updateFailures).length, 1);
    });
  });

  it.effect('never comes where the app has no source, which it says from the start', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      MutableRef.set(app.source, Option.none());

      const { atOnce, later } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          const first = yield* updateNow(install);

          yield* statesToEnd(install);
          yield* startViewer(install);
          yield* TestClock.adjust(Duration.days(1));

          return {
            atOnce: first,
            later: yield* updateNow(install),
          };
        }),
      );

      assertSome(atOnce, UpdateState.cases.Off.make({}));
      assertSome(later, UpdateState.cases.Off.make({}));
      assert.strictEqual(MutableRef.get(app.server.listings), 0);
      deepStrictEqual(MutableRef.get(app.updateFailures), []);
    });
  });

  it.effect('leaves an update that is ready shown as ready', () => {
    return Effect.gen(function* () {
      const { app, newer } = yield* offeredUpdate;

      const shown = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* updatesToReady(install);
          yield* untilNextLook(INTERVAL);
          MutableRef.set(app.server.files, {});
          yield* TestClock.adjust(INTERVAL);
          yield* untilNextLook(PAUSE);

          return yield* updateNow(install);
        }),
      );

      assertSome(
        shown,
        UpdateState.cases.Ready.make({
          version: newer.version,
        }),
      );
      assert.strictEqual(MutableRef.get(app.updateFailures).length, 1);
    });
  });
});
