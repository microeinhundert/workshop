import { Duration, Effect, type Function } from 'effect';

import { ReferencePageFailed, ReferencePageHung } from '#src/features/reference/model/reference-failures.ts';
import { rejectionReason } from '#src/shared/model/rejection-reason.ts';

/**
 * Runs one of Playwright's steps, `name` saying what it does; fails with `ReferencePageFailed`, naming the step and
 * Playwright's reason, where it rejects, and with `ReferencePageHung` where it has not settled by the deadline, as a
 * promise of the page's hook that never settles would otherwise hang the command.
 */
export const playwrightStep = <Value>(name: string, run: Function.LazyArg<Promise<Value>>, deadline: Duration.Duration) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return ReferencePageFailed.make({
        message: `The reference page could not ${name}: ${rejectionReason(cause)}`,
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

/**
 * Closes what Playwright opened, by the deadline. A close that fails or hangs fails nothing, since the work's own
 * outcome is settled, but is logged (`reference_page_unclosed`): it may have left a Chrome that still uses the GPU.
 */
export const playwrightClose = (close: Function.LazyArg<Promise<void>>, deadline: Duration.Duration) => {
  return playwrightStep('close', close, deadline).pipe(
    Effect.tapError(({ message }) => {
      return Effect.logWarning('reference_page_unclosed').pipe(Effect.annotateLogs('reason', message));
    }),
    Effect.ignore,
  );
};
