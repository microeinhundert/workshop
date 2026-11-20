import { Duration, Effect, Semaphore } from 'effect';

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
 * Runs codec work while holding the isolate's codec permit. The permit is shared by every request of the isolate,
 * so the wait for it is bounded by the waiting request: past {@link MAX_PERMIT_WAIT} the work is not started and
 * the effect fails with the caller's `busy` failure.
 */
export const withCodecPermit = <Busy>(busy: () => Busy) => {
  return <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) => {
    const permit = CODEC_PERMIT.takeScoped(1).pipe(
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
