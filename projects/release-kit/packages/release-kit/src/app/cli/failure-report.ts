import { type FixableFailure, withFixLine } from '@microeinhundert/kit-foundation';
import { Console, Effect } from 'effect';

/**
 * Runs a subcommand with the failure that ends it written to standard error as what is wrong and a `Fix:` line, then
 * failing on, so the process ends with 1 and the job's log shows the step that clears it.
 */
export const withFixReport = <Value, Failure extends FixableFailure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.tapError(program, (failure) => {
    return Console.error(withFixLine(failure));
  });
};
