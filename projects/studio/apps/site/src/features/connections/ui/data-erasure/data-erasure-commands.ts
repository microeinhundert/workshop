import { Cause, Effect, ErrorReporter } from 'effect';

import { DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { causeFailureMessage, settleCall, type StreamFailure } from '#src/shared/model/call-failure.ts';

/**
 * Settles the call that erases all the user's data into the erasure's own message: the success message once everything
 * was erased, else the failure message with the message the page shows for the failure. A defect is reported to the
 * error reporters and answered as a failure too: a Command body that dies would crash the root of the page, which then
 * never learns that the erasure ended.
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
    Effect.catchDefect((defect) => {
      const cause = Cause.die(defect);

      return Effect.andThen(
        ErrorReporter.report(cause),
        Effect.succeed(
          DataErasureMessage.FailedEraseAll({
            message: causeFailureMessage(cause),
          }),
        ),
      );
    }),
  );
};
