import { Effect, Predicate } from 'effect';
import { type CliError, CliOutput, TerminalCapabilities } from 'effect/cli';

/**
 * Whether an error the command line prints is a hook's refusal (`HookRefused`), which Claude Code shows the agent as
 * the hook wrote it.
 */
const isRefusal = (error: CliError.CliError) => {
  return Predicate.isTagged(error, 'UserError') && Predicate.isTagged(error.cause, 'HookRefused');
};

/**
 * The formatter the kit prints with: the command line's default one, in color only where the terminal shows it, except
 * that a hook's refusal is written as its message alone, `<reason>\nFix: <fix>`, without the `ERROR` heading and the
 * indent the default one adds, since Claude Code passes a refusal's standard error to the agent as it is and the docs
 * quote it.
 */
export const cliFormatter = Effect.gen(function* () {
  const terminalCapabilities = yield* TerminalCapabilities.TerminalCapabilities;

  const formatter = CliOutput.defaultFormatter({
    colors: terminalCapabilities.canColor,
  });

  return CliOutput.Formatter.of({
    formatCliError: formatter.formatCliError,
    formatError: (error) => {
      if (isRefusal(error)) {
        return error.message;
      }

      return formatter.formatError(error);
    },
    formatErrors: formatter.formatErrors,
    formatHelpDoc: formatter.formatHelpDoc,
    formatVersion: formatter.formatVersion,
  });
});
