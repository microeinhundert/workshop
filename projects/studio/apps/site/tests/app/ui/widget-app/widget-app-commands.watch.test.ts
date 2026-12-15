import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { SLOW_SAVE, watchingSave } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';

/**
 * What the watch has answered once the clock has moved by a duration.
 */
const answeredAfter = Effect.fnUntraced(function* (elapsed: Duration.Duration) {
  const answer = yield* Ref.make(Option.none<typeof WidgetAppMessage.Type>());

  yield* Effect.forkChild(
    Effect.flatMap(watchingSave, (message) => {
      return Ref.set(answer, Option.some(message));
    }),
  );
  yield* Effect.yieldNow;
  yield* TestClock.adjust(elapsed);

  return yield* Ref.get(answer);
});

describe('Watching how long a save takes', () => {
  it.effect('says nothing before the time a save may run quietly has passed', () => {
    return Effect.gen(function* () {
      const answer = yield* answeredAfter(Duration.subtract(SLOW_SAVE, Duration.millis(1)));

      assert.isTrue(Option.isNone(answer));
    });
  });

  it.effect('answers that the save is slow once the time has passed', () => {
    return Effect.gen(function* () {
      const answer = yield* answeredAfter(SLOW_SAVE);

      assert.deepStrictEqual(answer, Option.some(WidgetAppMessage.SlowedSave()));
    });
  });
});
