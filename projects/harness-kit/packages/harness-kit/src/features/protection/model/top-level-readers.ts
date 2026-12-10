import { type Command, programName, type Script, unwrap, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Predicate, Result } from 'effect';

import { isSupplied, wordsRun } from '#src/features/protection/model/fed-runs.ts';

/**
 * The program a simple command starts, by its words; empty for none.
 */
export const firstProgram = (words: readonly string[]) => {
  return pipe(Array.head(words), Option.map(programName), Option.getOrElse(Function.constant('')));
};

/**
 * A pipeline of the top-level script with the index of a stage in it that reads its code from its input, and whether a
 * program supplies it (`xargs`, a `coproc`), which the line's input then is the whole of.
 */
export interface Reader {
  readonly index: number;
  readonly stages: readonly Command[];
  readonly supplied: boolean;
}

/**
 * The reader a stage of a pipeline is, if it is a simple command that runs an interpreter reading its code from its
 * input.
 */
const requireReader = (stages: readonly Command[], index: number, folder: string) => {
  const stage = Array.get(stages, index);

  if (Option.isNone(stage) || !Predicate.isTagged(stage.value, 'SimpleCommand')) {
    return Result.failVoid;
  }

  const words = Array.map(stage.value.words, wordText);

  const reads = Option.exists(wordsRun(words, folder), ({ stdin }) => {
    return stdin;
  });

  if (!reads) {
    return Result.failVoid;
  }

  return Result.succeed<Reader>({
    index,
    stages,
    supplied: isSupplied(unwrap(words).wrappers),
  });
};

/**
 * The stages of the top-level script that read their code from their input, each with its pipeline.
 */
export const topLevelReaders = (script: Script, folder: string): readonly Reader[] => {
  return Array.flatMap(script.statements, ({ body }) => {
    return Array.flatMap(body.pipelines, ({ commands: stages }) => {
      return Array.filterMap(stages, (_, index) => {
        return requireReader(stages, index, folder);
      });
    });
  });
};
