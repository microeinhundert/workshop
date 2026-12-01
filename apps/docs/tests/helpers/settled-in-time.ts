import { Effect, type Function, pipe, Predicate, String } from 'effect';
import { errors } from 'playwright';

import { WaitRejected } from '#tests/helpers/settled-in-time-failures.ts';

/**
 * The name Playwright gives its timeout errors (its bundled class itself is named otherwise).
 */
const PLAYWRIGHT_TIMEOUT = new errors.TimeoutError(String.empty).name;

/**
 * Whether a rejection is anything but Playwright's own timeout, told by the name Playwright gives the error, which
 * survives a second copy of the module where `instanceof` would not.
 */
const isOtherThanTimeout = (rejected: WaitRejected) => {
  return !(Predicate.isError(rejected.cause) && rejected.cause.name === PLAYWRIGHT_TIMEOUT);
};

/**
 * Whether a Playwright wait settled before its timeout: `false` when Playwright gave up waiting, a defect for any other
 * rejection, such as a page or browser that crashed, so a crash fails the test as a crash.
 */
export const settledInTime = (wait: Function.LazyArg<Promise<unknown>>) => {
  return pipe(
    Effect.tryPromise({
      catch: (cause) => {
        return WaitRejected.make({
          cause,
          message: globalThis.String(cause),
        });
      },
      try: wait,
    }),
    Effect.catchIf(isOtherThanTimeout, (rejected) => {
      return Effect.die(rejected.cause);
    }),
    Effect.isSuccess,
  );
};
