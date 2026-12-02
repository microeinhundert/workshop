import { type Duration, Effect } from 'effect';

import { BflError, BflTimedOut } from '#src/shared/model/bfl-failures.ts';

/**
 * How long one BFL call may take, and the error message reported when it takes longer.
 */
export interface Deadline {
  readonly duration: Duration.Input;
  readonly message: string;
}

/**
 * Runs a scoped BFL call and fails with a `BflError` when it exceeds its deadline, so a hanging provider
 * cannot hold a request open. The deadline covers reading and decoding the body, which a client timeout would not.
 */
export const withDeadline = ({ duration, message }: Deadline) => {
  return <Success, Failure, Requirements>(call: Effect.Effect<Success, Failure, Requirements>) => {
    return Effect.scoped(call).pipe(
      Effect.timeoutOrElse({
        duration,
        orElse: () => {
          return Effect.fail(
            BflError.make({
              message,
              reason: BflTimedOut.make(),
            }),
          );
        },
      }),
    );
  };
};
