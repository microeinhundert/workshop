import { Console, Context, Effect, Option } from 'effect';
import { CliError, CliOutput, TerminalCapabilities } from 'effect/cli';

/**
 * The formatter `Command.run` prints a user message with: the one installed, else the default one, in color only where
 * the terminal shows it.
 */
const cliFormatter = Effect.gen(function* () {
  const context = yield* Effect.context();
  const terminalCapabilities = yield* TerminalCapabilities.TerminalCapabilities;

  return Option.getOrElse(Option.fromUndefinedOr(Context.getOrUndefined(context, CliOutput.Formatter)), () => {
    return CliOutput.defaultFormatter({
      colors: terminalCapabilities.canColor,
    });
  });
});

/**
 * A failure that carries a user message through `CliError.userMessage`, with the message.
 */
export interface UserFailure {
  readonly failure: object;
  readonly message: string;
}

/**
 * Writes a failure with a user message to standard error as `Command.run` writes it. `withFailureReport` loads it only
 * for a failure the command line has not printed, so a hook call that is let through never loads `effect/cli`'s output.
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
