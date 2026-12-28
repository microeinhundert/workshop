import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Duration, Effect, Schedule } from 'effect';

import { CHANGED, placed, READY } from '#tests/helpers/known-starts.ts';
import { buildsOf, openedBuilds, recordsOf, type StandInManner, type StandInPlaces } from '#tests/helpers/stand-in-apps.ts';
import { leftHandOver, type PlacedBuilds } from '#tests/helpers/stand-in-starts.ts';
import { opensUpTo, ranOnce, WHOLE_RUN_TIMEOUT } from '#tests/helpers/whole-runs.ts';

/**
 * Opens an app in a process of its own that ends once it has done what its start says, and gives that.
 */
const openedOnce = (places: StandInPlaces, { from, version }: { readonly from: string; readonly version: string }) => {
  return ranOnce('editor-program.ts', places, {
    EDITOR_BUNDLE: places.bundle,
    EDITOR_FROM: from,
    EDITOR_VERSION: version,
  });
};

/**
 * Waits until the record of the change is at the end it is to come to, and gives what is there of it by then.
 */
const recordUpTo = Effect.fnUntraced(function* (places: StandInPlaces, record: string) {
  yield* recordsOf(places).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      until: Array.contains(record),
    }),
    Effect.timeoutOption(Duration.seconds(30)),
  );

  return yield* recordsOf(places);
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('A change of an app from its start to its end', (it) => {
  it.effect.each<{
    readonly builds: PlacedBuilds;
    readonly manner: StandInManner;
    readonly opened: readonly string[];
    readonly record: string;
  }>([
    {
      builds: CHANGED,
      manner: 'confirms',
      opened: ['1.5.0'],
      record: 'confirmed.json',
    },
    {
      builds: READY,
      manner: 'crashes',
      opened: ['1.5.0', '1.4.0'],
      record: 'refused.json',
    },
  ])(
    'puts a newer app that $manner where it belongs once this one has quit',
    ({ builds, manner, opened, record }) => {
      return Effect.gen(function* () {
        const places = yield* leftHandOver({
          builds: READY,
          manner,
        });

        const told = yield* openedOnce(places, {
          from: places.bundle,
          version: '1.4.0',
        });

        yield* opensUpTo(places, opened.length);

        const records = yield* recordUpTo(places, record);

        // As long as an app that is opened once too often needs to be.
        yield* Effect.sleep(Duration.seconds(1));
        const given = yield* openedBuilds(places);
        const left = yield* buildsOf(places);

        assert.strictEqual(told, 'Leave');
        deepStrictEqual(given, opened);
        deepStrictEqual(left, placed(builds));
        assertSome(Array.head(records), record);
      });
    },
    WHOLE_RUN_TIMEOUT,
  );

  it.effect(
    'opens the app in the place once the one that gives way to it has quit',
    () => {
      return Effect.gen(function* () {
        const places = yield* leftHandOver({
          builds: CHANGED,
          record: {
            stage: 'trial',
          },
        });

        const told = yield* openedOnce(places, {
          from: places.aside,
          version: '1.4.0',
        });

        const opened = yield* opensUpTo(places, 1);

        assert.strictEqual(told, 'Leave');
        deepStrictEqual(opened, ['1.5.0']);
      });
    },
    WHOLE_RUN_TIMEOUT,
  );
});
