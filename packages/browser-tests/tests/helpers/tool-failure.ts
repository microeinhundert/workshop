import { Effect, Schema } from 'effect';
import { CliError } from 'effect/cli';

import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What a person reads of the tool failure `effect` fails with; any other outcome is a defect of the test.
 */
export const toolFailureMessage = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.flip(effect).pipe(
    Effect.filterOrElse(Schema.is(ToolFailed), (failure) => {
      return Effect.die(failure);
    }),
    Effect.map((failure) => {
      return failure[CliError.userMessage];
    }),
  );
};
