import { Array, Function, Match, Option, pipe, Schema } from 'effect';

import { Wrapper } from '#src/features/invocation/model/invocation.ts';
import { heldInput, scriptOutput } from '#src/features/invocation/model/produced-text.ts';
import type { TextReader } from '#src/features/invocation/model/reading.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import { SHELLS } from '#src/features/invocation/model/wrappers.ts';
import { ProcessSubstitution, type SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The input script a shell's own operand gives it: the output of the process substitution of `bash <(echo …)`.
 */
const substitutedInput = (command: SimpleCommand, unwrapped: Unwrapped, reader: TextReader) => {
  return pipe(
    Option.liftPredicate(unwrapped, ({ argv, runs }) => {
      return runs === 'command' && Array.contains(SHELLS, programName(Option.getOrElse(Array.head(argv), Function.constant(''))));
    }),
    Option.flatMap(({ consumed }) => {
      return Array.get(command.words, consumed + 1);
    }),
    Option.flatMap((word) => {
      return Array.head(word.parts);
    }),
    Option.filter(Schema.is(ProcessSubstitution)),
    Option.flatMap(({ script }) => {
      return scriptOutput(script, reader);
    }),
  );
};

/**
 * The script a shell reads as its input when the line holds it: its heredoc or here-string when it reads its input, or
 * the output of the process substitution it runs as a file.
 */
const shellInput = (command: SimpleCommand, unwrapped: Unwrapped, reader: TextReader) => {
  const held = Match.value(unwrapped.runs).pipe(
    Match.when('input', () => {
      return heldInput(command, reader);
    }),
    Match.whenOr('command', 'script', () => {
      return Option.none<string>();
    }),
    Match.exhaustive,
  );

  return Option.orElse(held, () => {
    return substitutedInput(command, unwrapped, reader);
  });
};

/**
 * The script a command runs that the walk parses again, with the wrapper that runs it: the string of `sh -c` or
 * `eval`, a shell's heredoc or here-string, or the output of a process substitution a shell runs.
 */
export const derivedScript = (command: SimpleCommand, unwrapped: Unwrapped, reader: TextReader) => {
  return Match.value(unwrapped.runs).pipe(
    Match.when('script', () => {
      return Option.map(Array.head(unwrapped.argv), (text) => {
        return {
          text,
          wrappers: unwrapped.wrappers,
        };
      });
    }),
    Match.whenOr('command', 'input', () => {
      return Option.map(shellInput(command, unwrapped, reader), (text) => {
        return {
          text,
          wrappers: Array.append(
            unwrapped.wrappers,
            Wrapper.make({
              argv: Array.take(unwrapped.argv, 1),
              runs: 'input',
            }),
          ),
        };
      });
    }),
    Match.exhaustive,
  );
};
