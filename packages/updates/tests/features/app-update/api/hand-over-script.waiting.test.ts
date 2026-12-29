import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { Duration, Effect } from 'effect';

import { begunRun, openedOldApp, ranAfterQuit, SCRIPT_TIMEOUT } from '#tests/helpers/hand-over-runs.ts';
import { openedBuilds, recordsOf } from '#tests/helpers/stand-in-apps.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('how long the script waits for a newer app to confirm', (it) => {
  it.effect(
    'takes a new app that it saw run and that ended for one that failed, long before the time to confirm is up',
    () => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('crashes');

        const [taken] = yield* Effect.timed(
          ranAfterQuit(begun, {
            confirming: '40',
          }),
        );

        const records = yield* recordsOf(begun.places);

        assertTrue(Duration.isLessThan(taken, Duration.seconds(20)));
        deepStrictEqual(records, ['refused.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'waits for a new app that the Mac starts later than one that has ended is waited for',
    () => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('starts-late');

        yield* ranAfterQuit(begun, {
          confirming: '30',
        });
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        deepStrictEqual(opened, ['1.5.0']);
        deepStrictEqual(records, ['confirmed.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'waits anew for a new app that went since the old one had been opened once more, which then gives way to it',
    () => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('starts-late');

        yield* openedOldApp(begun.places);
        yield* ranAfterQuit(begun, {
          confirming: '30',
        });
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        deepStrictEqual(opened, ['1.5.0', '1.5.0']);
        deepStrictEqual(records, ['confirmed.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );
});
