import { Duration, Effect, Function, Schedule } from 'effect';

import { freeRoom } from '#src/features/install/api/disk-room.ts';

/**
 * How often the disk is asked for its room while a newer Version waits for it: a person who frees some looks whether
 * that was enough, and asking costs next to nothing.
 */
const ROOM_INTERVAL = Duration.seconds(10);

/**
 * Waits until the disk has this many bytes more than now, and shows how many are still missing as that changes. It asks
 * the disk alone, and never the source.
 */
export const awaitRoom = Effect.fnUntraced(function* (missing: number, showMissing: (missing: number) => Effect.Effect<void>) {
  const needed = missing + (yield* freeRoom());

  /**
   * Whether there is enough room by now; what is missing is shown where there is not.
   */
  const hasRoom = Effect.gen(function* () {
    const left = needed - (yield* freeRoom());

    if (left > 0) {
      yield* showMissing(left);
    }

    return left <= 0;
  });

  yield* Effect.repeat(hasRoom, {
    schedule: Schedule.spaced(ROOM_INTERVAL),
    until: Function.identity<boolean>,
  });
});
