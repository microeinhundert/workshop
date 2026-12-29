import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Match, Option, pipe, Schema } from 'effect';

import type { TextReader } from '#src/features/invocation/model/reading.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import { type Script, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';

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
export const heldInput = (command: SimpleCommand, reader: TextReader) => {
  return Array.findFirst(command.redirections, (redirection) => {
    return Match.valueTags(redirection, {
      Heredoc: reader.bodyText,
      HereString: ({ word }) => {
        return Option.some(reader.wordText(word));
      },
      Redirection: () => {
        return Option.none<string>();
      },
    });
  });
};

/**
 * The text a command writes to its output when the line holds it: what `echo` or
 * `printf` prints, where the reader takes it to print its arguments as they are,
 * or the input a command such as `cat` reads from a heredoc or a here-string.
 */
export const producedText = (command: SimpleCommand, reader: TextReader) => {
  const texts = Array.map(command.words, reader.wordText);
  const program = programName(Option.getOrElse(Array.head(texts), Function.constant('')));
  const args = Array.drop(texts, 1);

  return Option.match(PRINTERS.lookup(program), {
    onNone: () => {
      return heldInput(command, reader);
    },
    onSome: (print) => {
      if (!reader.printsPlainly(program, args)) {
        return Option.none();
      }

      return Option.some(print(args));
    },
  });
};

/**
 * The text a script writes when it is one simple command whose
 * output the line holds, such as the `echo` of `bash <(echo …)`.
 */
export const scriptOutput = (script: Script, reader: TextReader) => {
  return pipe(
    Array.head(script.statements),
    Option.flatMap(({ body }) => {
      return Array.head(body.pipelines);
    }),
    Option.flatMap(({ commands }) => {
      return Array.last(commands);
    }),
    Option.filter(Schema.is(SimpleCommand)),
    Option.flatMap((command) => {
      return producedText(command, reader);
    }),
  );
};
