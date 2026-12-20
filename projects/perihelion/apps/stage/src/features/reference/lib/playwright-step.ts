import { Duration, Effect, type Function, Predicate } from 'effect';

import { ReferencePageFailed, ReferencePageHung } from '#src/features/reference/model/reference-failures.ts';

/**
 * What a rejection says: an error's message, or the value as text.
 */
const reasonOf = (cause: unknown) => {
  if (Predicate.isError(cause)) {
    return cause.message;
  }

  return globalThis.String(cause);
};

/**
 * Runs one of Playwright's steps, `name` saying what it does; fails with `ReferencePageFailed`, naming the step and
 * Playwright's reason, where it rejects, and with `ReferencePageHung` where it has not settled by the deadline, as a
 * promise of the page's hook that never settles would otherwise hang the command.
 */
export const playwrightStep = <Value>(name: string, run: Function.LazyArg<Promise<Value>>, deadline: Duration.Duration) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return ReferencePageFailed.make({
        message: `The reference page could not ${name}: ${reasonOf(cause)}`,
      });
    },
    try: run,
  }).pipe(
    Effect.timeoutOrElse({
      duration: deadline,
      orElse: () => {
        return Effect.fail(
          ReferencePageHung.make({
            message: `The reference page did not ${name} within ${Duration.format(deadline)}: close other programs using the GPU and run it again.`,
          }),
        );
      },
    }),
  );
};
