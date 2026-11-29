import { Duration, Effect, Schedule, Semaphore } from 'effect';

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
 * Releases the permit when the attempt that ends took it, and nothing otherwise.
 */
const releaseIfTaken = (taken: boolean) => {
  if (!taken) {
    return Effect.void;
  }

  return CODEC_PERMIT.release(1);
};

/**
 * Whether an attempt took the permit, which ends the wait for it.
 */
const isTaken = (taken: boolean) => {
  return taken;
};

/**
 * Takes the permit if it is free, releasing it when the scope closes, and reports whether it was taken.
 */
const takeIfFree = Effect.acquireRelease(CODEC_PERMIT.takeIfAvailable(1), releaseIfTaken);

/**
 * Runs codec work while holding the isolate's codec permit. The permit is shared by every request of the isolate, and
 * a waiting request checks for it on its own timer every {@link PERMIT_CHECK_INTERVAL} instead of waiting to be woken:
 * workerd drops work that one request schedules for another once the scheduling request has answered, so a waiter
 * woken by the request releasing the permit would never resume. The wait is bounded by the waiting request: past
 * {@link MAX_PERMIT_WAIT} the work is not started and the effect fails with the caller's `busy` failure.
 */
export const withCodecPermit = <Busy>(busy: () => Busy) => {
  return <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) => {
    const permit = takeIfFree.pipe(
      Effect.repeat({
        schedule: Schedule.spaced(PERMIT_CHECK_INTERVAL),
        until: isTaken,
      }),
      Effect.timeoutOrElse({
        duration: MAX_PERMIT_WAIT,
        orElse: () => {
          return Effect.fail(busy());
        },
      }),
    );

    return Effect.scoped(Effect.andThen(permit, work));
  };
};
