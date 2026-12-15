import { Cause, Effect, ErrorReporter } from 'effect';

import { DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { causeFailureMessage, settleCall, type StreamFailure } from '#src/shared/model/call-failure.ts';

/**
 * Reports a defect of the erasure to the error reporters, then answers the failure message the page shows for it. A
 * Command body that dies would crash the root of the page, which then never learns that the erasure ended.
 */
const failedOnDefect = (defect: unknown) => {
  const cause = Cause.die(defect);

  return Effect.andThen(
    ErrorReporter.report(cause),
    Effect.succeed(
      DataErasureMessage.FailedEraseAll({
        message: causeFailureMessage(cause),
      }),
    ),
  );
};

/**
 * Settles the call that erases all the user's data into the erasure's own message: the success message once
 * everything was erased, else the failure message with the message the page shows for the failure, a defect included.
 */
export const settleErasure = (erasing: Effect.Effect<unknown, StreamFailure>) => {
  return erasing.pipe(
    settleCall({
      onFailure: (message) => {
        return DataErasureMessage.FailedEraseAll({
          message,
        });
      },
      onSuccess: () => {
        return DataErasureMessage.SucceededEraseAll();
      },
    }),
    Effect.catchDefect(failedOnDefect),
  );
};
