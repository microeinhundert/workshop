import { Console, Effect, Match } from 'effect';
import { CliOutput } from 'effect/cli';

/**
 * Prints the help and the errors of an invocation that is refused on standard error.
 */
const presentRefusal = Effect.fnUntraced(function* ({ errors, helpDoc }: CliOutput.Presenter.InvalidInvocation) {
  const formatter = yield* CliOutput.Formatter;

  yield* Console.error(formatter.formatHelpDoc(helpDoc));
  yield* Console.error(formatter.formatErrors(errors));
});

/**
 * Prints the help of an invocation the command line refuses on standard error beside its errors: by default the help
 * goes to standard output, where a program that reads a command's JSON would take it for the answer. Help or a version
 * that was asked for is an answer and stays there.
 */
export const REFUSALS_ON_STANDARD_ERROR = CliOutput.layerPresenter({
  present: (event) => {
    return Match.value(event).pipe(Match.tag('InvalidInvocation', presentRefusal), Match.orElse(CliOutput.defaultPresenter.present));
  },
});
