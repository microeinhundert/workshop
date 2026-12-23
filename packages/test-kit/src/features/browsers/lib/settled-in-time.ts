import { thrownError, thrownText } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Option, pipe, String } from 'effect';
import { errors } from 'playwright';

import { WaitRejected, WaitTimedOut } from '#src/features/browsers/lib/settled-in-time-failures.ts';

/**
 * The name Playwright gives its timeout errors (its bundled class itself is named otherwise).
 */
const PLAYWRIGHT_TIMEOUT = new errors.TimeoutError(String.empty).name;

/**
 * Whether a rejection is anything but Playwright's own timeout, told by the name Playwright gives the error, which
 * survives a second copy of the module where `instanceof` would not.
 */
const isOtherThanTimeout = (rejected: WaitRejected) => {
  return !Option.exists(thrownError(rejected.cause), ({ name }) => {
    return name === PLAYWRIGHT_TIMEOUT;
  });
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
          message: thrownText(cause),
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

/**
 * What a Playwright wait on a page waits for, with its own timeout: the page's URL, what it waits for and how long it
 * may take.
 */
interface PageWaitTarget {
  readonly awaited: string;
  readonly page: string;
  readonly timeout: Duration.Duration;
}

/**
 * A Playwright wait on a page with its own timeout, and the wait itself, handed that time in milliseconds as
 * Playwright's `timeout` option.
 */
interface PageWait<Value> extends PageWaitTarget {
  readonly wait: (timeout: number) => Promise<Value>;
}

/**
 * What a wait that gave up says: the page, what it waited for and how long.
 */
const timedOutMessage = ({ awaited, page, timeout }: PageWaitTarget) => {
  return `${page}: gave up waiting for ${awaited} after ${Duration.format(timeout)}`;
};

/**
 * Caps a wait on a page that takes no timeout of its own, such as axe's check or a `page.evaluate`: fails with
 * `WaitTimedOut`, naming the page and what it waited for, once the timeout runs out. The timeout runs on the `Clock` of
 * the context, so a caller must run on the live clock (`it.live`, or a `layer(…)` with `excludeTestServices`): under
 * the `TestClock` it never runs out.
 */
export const withinTime = (target: PageWaitTarget) => {
  return <Value, Failure, Requirements>(wait: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.timeoutOrElse(wait, {
      duration: target.timeout,
      orElse: () => {
        return Effect.fail(
          WaitTimedOut.make({
            message: timedOutMessage(target),
          }),
        );
      },
    });
  };
};

/**
 * Runs a Playwright wait with its own timeout, so that a wait for what never comes ends there rather than at the test's
 * timeout: fails with `WaitTimedOut`, naming the page and what it waited for, when Playwright gives up; a defect for
 * any other rejection, as with `settledInTime`.
 */
export const waitedInTime = <Value>(pageWait: PageWait<Value>) => {
  return pipe(
    settledInTime(() => {
      return pageWait.wait(Duration.toMillis(pageWait.timeout));
    }),
    Effect.filterOrFail(Function.identity, () => {
      return WaitTimedOut.make({
        message: timedOutMessage(pageWait),
      });
    }),
    Effect.asVoid,
  );
};
