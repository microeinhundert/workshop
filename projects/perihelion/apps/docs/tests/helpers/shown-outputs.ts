import { Array, Function, Option, pipe, Result, String } from 'effect';

import { commandLinesIn } from '#tests/helpers/example-tabs.ts';
import { sentBy, type SentRequests } from '#tests/helpers/shell-requests.ts';

/**
 * A block titled "Output", and the shell block right before it where one stands there.
 */
const SHOWN_OUTPUT = /(?:```sh[^\n]*\n(?<commands>(?:(?!```)[\s\S])*)```\s*)?```\w+ title="Output"\n(?<output>[\s\S]*?)\n\s*```/gu;

/**
 * What a page says a command prints: the text of its block titled "Output", and the
 * command lines of the shell block right before it, none where another thing stands there.
 */
interface ShownOutput {
  readonly commandLines: readonly (readonly string[])[];
  readonly output: string;
}

/**
 * Every block titled "Output" a text holds, each with the command lines it follows.
 */
export const shownOutputsIn = (text: string): readonly ShownOutput[] => {
  return pipe(
    text,
    String.matchAll(SHOWN_OUTPUT),
    Array.fromIterable,
    Array.map(({ groups }): ShownOutput => {
      return {
        commandLines: commandLinesIn(groups?.commands ?? ''),
        output: groups?.output ?? '',
      };
    }),
  );
};

/**
 * What the command lines before a block titled "Output" print, one after another; none
 * where no command line stands there, or one that the stand-in for the stage does not answer.
 */
const printedBefore = (sent: readonly SentRequests[], { commandLines }: ShownOutput) => {
  if (Array.isReadonlyArrayEmpty(commandLines)) {
    return Option.none();
  }

  const runs = Array.map(commandLines, (commandLine) => {
    return sentBy(sent, commandLine);
  });

  return Option.map(Option.all(runs), (answered) => {
    return pipe(
      answered,
      Array.filterMap(({ output }) => {
        return Result.liftPredicate(output, String.isNonEmpty, Function.constVoid);
      }),
      Array.join('\n'),
    );
  });
};

/**
 * Where the blocks titled "Output" of a page show anything but what the command
 * lines right before them print, as the page, what they print and what it shows.
 */
export const outputMismatches = (sent: readonly SentRequests[], page: string, text: string) => {
  return Array.filterMap(shownOutputsIn(text), (shown) => {
    const printed = printedBefore(sent, shown);

    if (Option.contains(printed, shown.output)) {
      return Result.failVoid;
    }

    return Result.succeed({
      page,
      printed: Option.getOrElse(printed, Function.constant('nothing this test can run')),
      shown: shown.output,
    });
  });
};
