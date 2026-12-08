import { assert, describe, it } from '@effect/vitest';
import { Cause, Duration, Effect, Exit, Fiber, Function } from 'effect';

import { meetingPoint } from '#tests/helpers/meeting-point.ts';

describe('Meeting point', () => {
  it.effect('lets the parties go once every one has arrived', () => {
    return Effect.gen(function* () {
      const point = yield* meetingPoint(2);
      const first = yield* Effect.forkChild(point.meet);

      yield* point.meet;
      const exit = yield* Fiber.await(first);

      assert.isTrue(Exit.isSuccess(exit));
    });
  });

  it.effect('ends a party with a message where the others never arrive within real time', () => {
    return Effect.gen(function* () {
      const point = yield* meetingPoint(2, Duration.millis(20));

      const exit = yield* Effect.exit(point.meet);

      const message = Exit.match(exit, {
        onFailure: Cause.pretty,
        onSuccess: Function.constant(''),
      });

      assert.include(message, '1 of 2 runs reached the meeting point within 20ms: the other run never reached it');
    });
  });
});
