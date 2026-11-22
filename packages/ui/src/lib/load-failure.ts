import { Duration, Effect, Number } from 'effect';
import { Atom } from 'effect/reactivity';

import { type ComponentHandle, useState } from '#src/lib/component-atoms.ts';
import { onEvent } from '#src/lib/component-programs.ts';

/**
 * How many times a failed load is tried again before the element counts as failed.
 */
const MAX_RETRIES = 3;

/**
 * How long a load waits before its next try: two seconds longer after every failure, so a busy server gets room to
 * catch up.
 */
const backoff = (failures: number) => {
  return Duration.seconds(Number.multiply(failures, 2));
};

/**
 * How a load failure is handled: how long a load waits before its next try, given the number of failures so far.
 */
interface LoadFailureOptions {
  readonly retryDelay?: (failures: number) => Duration.Duration;
}

/**
 * Tracks whether an element such as an image failed to load for good. `markFailed` is the mixin for the element: an
 * `error` event takes the element away for a pause (`retrying` reads `true`) and then lets the component render a
 * fresh one, which makes the browser request its source again; once the retries are spent, `failed` reads `true` and
 * the component can render a fallback instead.
 */
export const useLoadFailure = <Props>(handle: ComponentHandle<Props>, { retryDelay = backoff }: LoadFailureOptions = {}) => {
  const failures = useState(handle, 0);
  const retrying = useState(handle, false);

  const markFailed = onEvent(handle, 'error', () => {
    return Effect.gen(function* () {
      const failedTries = yield* Atom.get(failures.atom);

      yield* Atom.update(failures.atom, Number.increment);

      if (failedTries < MAX_RETRIES) {
        yield* Atom.set(retrying.atom, true);
        yield* Effect.sleep(retryDelay(failedTries + 1));
        yield* Atom.set(retrying.atom, false);
      }
    });
  });

  return {
    failed: () => {
      return failures.read() > MAX_RETRIES;
    },
    markFailed,
    retrying: retrying.read,
  };
};
