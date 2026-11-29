import { Duration, Effect, Option, Schedule, Semaphore } from 'effect';

/**
 * Permit that admits one image decoder or renderer per isolate at a time.
 * Codecs hold whole bitmaps in memory, so running them one by one keeps the aggregate within the Worker limit.
 */
const CODEC_PERMIT = Semaphore.makeUnsafe(1);

/**
 * How long a request waits for the codec work of other requests before it gives up.
 */
const MAX_PERMIT_WAIT = Duration.seconds(10);

/**
 * How often a waiting request checks whether the permit is free again.
 */
const PERMIT_CHECK_INTERVAL = Duration.millis(50);

/**
 * How often a waiting request checks for the permit, until {@link MAX_PERMIT_WAIT} has passed.
 */
const PERMIT_CHECKS = Schedule.max([Schedule.spaced(PERMIT_CHECK_INTERVAL), Schedule.during(MAX_PERMIT_WAIT)]);

/**
 * Runs codec work while holding the isolate's codec permit. The permit is shared by every request of the isolate, and
 * a waiting request checks for it on its own timer every {@link PERMIT_CHECK_INTERVAL} instead of waiting to be woken:
 * workerd drops work that one request schedules for another once the scheduling request has answered, so a waiter
 * woken by the request releasing the permit would never resume. The wait is bounded by the waiting request: once a
 * check finds the permit taken after {@link MAX_PERMIT_WAIT}, the work is not started and the effect fails with the
 * caller's `busy` failure.
 */
export const withCodecPermit = <Busy>(busy: () => Busy) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) {
    const result = yield* CODEC_PERMIT.withPermitsIfAvailable(1)(work).pipe(
      Effect.repeat({
        schedule: PERMIT_CHECKS,
        until: Option.isSome,
      }),
    );

    if (Option.isNone(result)) {
      return yield* Effect.fail(busy());
    }

    return result.value;
  });
};
