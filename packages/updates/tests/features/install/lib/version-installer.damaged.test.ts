import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Duration, Effect, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { freshApp, offeredUpdate, opened, retriedAfter, tamper, type TestApp } from '#tests/helpers/install-runs.ts';
import { failureTag } from '#tests/helpers/install-states.ts';
import { untilNextLook } from '#tests/helpers/update-states.ts';
import { NEWER, offerNumber, openedToReady, openedToStart } from '#tests/helpers/viewer-histories.ts';

/**
 * How long an app stays open between two looks for an update.
 */
const INTERVAL = Duration.hours(4);

/**
 * Turns the archives the source of an app offers around, so that each has the size the list names and another hash.
 */
const damage = (app: TestApp) => {
  tamper(app, (bytes) => {
    return bytes.toReversed();
  });
};

/**
 * Opens an app for as long as it takes to look for an update this often, and gives how often it asked for an archive.
 */
const looked = Effect.fnUntraced(function* (app: TestApp, times: number) {
  MutableRef.set(app.server.asked, []);
  yield* opened(app, () => {
    return Effect.gen(function* () {
      yield* untilNextLook(INTERVAL);
      yield* TestClock.adjust(INTERVAL).pipe(
        Effect.andThen(untilNextLook(INTERVAL)),
        Effect.repeat({
          times: times - 2,
        }),
      );
    });
  });

  return MutableRef.get(app.server.asked).length;
});

layer(INSTALL_PLATFORM)('An archive that arrives damaged', (it) => {
  it.effect('is fetched once more as an update, and then no more, after a restart either', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      damage(app);
      const first = yield* looked(app, 4);
      const later = yield* looked(app, 2);

      deepStrictEqual([first, later], [2, 0]);
      assert.strictEqual(MutableRef.get(app.updateFailures).length, 2);
      deepStrictEqual(MutableRef.get(app.refused), []);
    });
  });

  it.effect('is no more in the way once the list names another', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      damage(app);
      yield* looked(app, 3);
      yield* offerNumber(app, '1.1.1');
      yield* openedToReady(app);
      const { started } = yield* openedToStart(app, 'works');

      deepStrictEqual(started, ['1.1.1']);
    });
  });

  it.effect('is fetched each time a person asks for it, where nothing is installed', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;

      yield* offerNumber(app, NEWER);
      damage(app);
      yield* retriedAfter(app, Effect.void);
      const { retried } = yield* retriedAfter(app, Effect.void);

      assertSome(failureTag(retried), 'ArchiveDamaged');
      assert.strictEqual(MutableRef.get(app.server.asked).length, 4);
    });
  });
});
