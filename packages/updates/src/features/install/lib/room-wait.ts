import { Duration, Effect, Function, Option, Schedule, SubscriptionRef } from 'effect';

import { freeRoom } from '#src/features/install/api/disk-room.ts';
import { type Installation, showLack } from '#src/features/install/lib/installation.ts';

/**
 * How often the disk is asked for its room while a newer Version waits for it: a person who frees some looks whether
 * that was enough, and asking costs next to nothing.
 */
const ROOM_INTERVAL = Duration.seconds(10);

/**
 * Waits until the disk has the room that a newer Version lacks, and shows what is still missing as it changes. It asks
 * the disk alone, and never the source.
 */
export const awaitRoom = Effect.fnUntraced(function* (installation: Installation) {
  const { lack } = yield* SubscriptionRef.get(installation.library);

  if (Option.isNone(lack)) {
    return;
  }

  const { missing, version } = lack.value;
  const needed = missing + (yield* freeRoom());

  /**
   * Whether there is enough room by now; what is missing is shown where there is not.
   */
  const hasRoom = Effect.gen(function* () {
    const left = needed - (yield* freeRoom());

    if (left > 0) {
      yield* showLack(installation, version, left);
    }

    return left <= 0;
  });

  yield* Effect.repeat(hasRoom, {
    schedule: Schedule.spaced(ROOM_INTERVAL),
    until: Function.identity<boolean>,
  });
});
