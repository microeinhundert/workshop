import { programName, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Result, String } from 'effect';

import type { NamedWrite } from '#src/features/protection/model/argv-writes.ts';

/**
 * The prefix programs whose output option writes a file of its own: the trace of `strace`, the report of `time`.
 */
const OUTPUT_PROGRAMS: readonly string[] = ['strace', 'time'];

/**
 * An output option that gives its file in the next word: `-o`, a cluster ending in it (`-fo`), `--output`.
 */
const SEPARATE_OUTPUT = /^(?:-[A-Za-z]*o|--output)$/u;

/**
 * An output option with its file attached: `-otrace.txt`, `--output=trace.txt`.
 */
const ATTACHED_OUTPUT = /^(?:-o|--output=)(.+)$/u;

/**
 * The files the output options among the words of a prefix program name.
 */
const outputFiles = (words: readonly string[]) => {
  return Array.filterMap(words, (word, index) => {
    const attached = pipe(
      word,
      String.match(ATTACHED_OUTPUT),
      Option.flatMap((match) => {
        return Array.get(match, 1);
      }),
    );

    if (Option.isSome(attached)) {
      return Result.succeed(attached.value);
    }

    if (!SEPARATE_OUTPUT.test(word)) {
      return Result.failVoid;
    }

    return Result.fromOption(Array.get(words, index + 1), Function.constVoid);
  });
};

/**
 * The files the prefix programs a command runs behind write through their output options (`strace -o FILE`, `time -o
 * FILE`), each with the form that writes it.
 */
export const wrapperTargets = (wrappers: readonly Wrapper[]): readonly NamedWrite[] => {
  return Array.flatMap(wrappers, ({ argv }) => {
    const name = pipe(Array.head(argv), Option.map(programName), Option.getOrElse(Function.constant('')));

    if (!Array.contains(OUTPUT_PROGRAMS, name)) {
      return [];
    }

    return Array.map(outputFiles(Array.drop(argv, 1)), (file): NamedWrite => {
      return {
        file,
        form: name,
        removal: false,
      };
    });
  });
};
