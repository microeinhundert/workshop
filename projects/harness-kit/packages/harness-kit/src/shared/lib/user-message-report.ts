import { Console, Effect } from 'effect';
import { CliError } from 'effect/cli';

import { cliFormatter } from '#src/shared/lib/cli-formatter.ts';

/**
 * A failure that carries a user message through `CliError.userMessage`, with the message.
 */
export interface UserFailure {
  readonly failure: object;
  readonly message: string;
}

/**
 * Writes a failure with a user message to standard error as the kit's command line writes it, with the kit's formatter
 * (`cliFormatter`). `withFailureReport` loads it only for a failure the command line has not printed, so a hook call
 * that is let through never loads `effect/cli`'s output.
 */
export const reportUserFailure = Effect.fnUntraced(function* ({ failure, message }: UserFailure) {
  const formatter = yield* cliFormatter;

  yield* Console.error(
    formatter.formatError(
      CliError.UserError.make({
        cause: failure,
        userMessage: message,
      }),
    ),
  );
});
