import { LookupTable } from '@studio/effect-kit';
import { Array, Match, Option, pipe, Schema } from 'effect';

import { programName } from '#src/features/invocation/model/word-value.ts';
import { type Script, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The options of `echo` that change how it prints, not what.
 */
const ECHO_OPTIONS = /^-[neE]+$/u;

/**
 * What the programs that print their arguments print, by program name, from their argument words.
 */
const PRINTERS = LookupTable.make({
  echo: (args: readonly string[]) => {
    return Array.join(
      Array.dropWhile(args, (arg) => {
        return ECHO_OPTIONS.test(arg);
      }),
      ' ',
    );
  },
  printf: (args: readonly string[]) => {
    return Array.join(args, ' ');
  },
});

/**
 * The text a command reads as its input when the line holds it: a heredoc's body or a here-string.
 */
export const heldInput = (command: SimpleCommand) => {
  return Array.findFirst(command.redirections, (redirection) => {
    return Match.valueTags(redirection, {
      Heredoc: ({ body }) => {
        return body;
      },
      HereString: ({ word }) => {
        return Option.some(wordText(word));
      },
      Redirection: () => {
        return Option.none<string>();
      },
    });
  });
};

/**
 * The text a command writes to its output when the line holds it: what `echo` or `printf` prints, or the input a
 * command such as `cat` reads from a heredoc or a here-string.
 */
export const producedText = (command: SimpleCommand) => {
  const texts = Array.map(command.words, wordText);

  return pipe(
    Array.head(texts),
    Option.flatMap((program) => {
      return LookupTable.lookup(PRINTERS, programName(program));
    }),
    Option.map((print) => {
      return print(Array.drop(texts, 1));
    }),
    Option.orElse(() => {
      return heldInput(command);
    }),
  );
};

/**
 * The text a script writes when it is one simple command whose output the line holds, such as the `echo` of
 * `bash <(echo …)`.
 */
export const scriptOutput = (script: Script) => {
  return pipe(
    Array.head(script.statements),
    Option.flatMap(({ body }) => {
      return Array.head(body.pipelines);
    }),
    Option.flatMap(({ commands }) => {
      return Array.last(commands);
    }),
    Option.filter(Schema.is(SimpleCommand)),
    Option.flatMap(producedText),
  );
};
