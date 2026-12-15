import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { SLOW_SAVE, watchingSave } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';

describe('Watching how long a save takes', () => {
  it.effect('says nothing before the time a save may run quietly has passed', () => {
    return Effect.gen(function* () {
      const watch = yield* Effect.forkChild(watchingSave);

      yield* TestClock.adjust(Duration.subtract(SLOW_SAVE, Duration.millis(1)));

      assert.isUndefined(watch.pollUnsafe());
    });
  });

  it.effect('answers that the save is slow once the time has passed', () => {
    return Effect.gen(function* () {
      const watch = yield* Effect.forkChild(watchingSave);

      yield* TestClock.adjust(SLOW_SAVE);

      assert.deepStrictEqual(yield* Fiber.join(watch), WidgetAppMessage.SlowedSave());
    });
  });
});
