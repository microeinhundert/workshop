import { type Command, programName, type Script, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Predicate, Result } from 'effect';

import { interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';

/**
 * The programs that run the command after them.
 */
const WRAPPERS = ['sudo', 'doas', 'env', 'nice', 'nohup', 'time', 'command', 'exec', 'timeout', 'stdbuf', 'setsid'];

/**
 * The program a simple command starts, by its words; empty for none.
 */
export const firstProgram = (words: readonly string[]) => {
  return pipe(Array.head(words), Option.map(programName), Option.getOrElse(Function.constant('')));
};

/**
 * Whether a simple command runs an interpreter that reads its code from its input from the given word on.
 */
const readsCodeFrom = (words: readonly string[], start: number, folder: string) => {
  return Option.exists(Array.get(words, start), (program) => {
    return Option.exists(interpreterRun(program, Array.drop(words, start + 1), folder), ({ stdin }) => {
      return stdin;
    });
  });
};

/**
 * Whether a simple command runs an interpreter that reads its code from its input, itself or behind a wrapper.
 */
const readsCode = (words: readonly string[], folder: string) => {
  if (readsCodeFrom(words, 0, folder)) {
    return true;
  }

  if (!Array.contains(WRAPPERS, firstProgram(words))) {
    return false;
  }

  return Array.some(words, (_, index) => {
    return readsCodeFrom(words, index, folder);
  });
};

/**
 * A pipeline of the top-level script with the index of a stage in it that reads its code from its input.
 */
export interface Reader {
  readonly index: number;
  readonly stages: readonly Command[];
}

/**
 * The stages of the top-level script that read their code from their input, each with its pipeline.
 */
export const topLevelReaders = (script: Script, folder: string): readonly Reader[] => {
  return Array.flatMap(script.statements, ({ body }) => {
    return Array.flatMap(body.pipelines, ({ commands: stages }) => {
      return Array.filterMap(stages, (stage, index) => {
        if (!Predicate.isTagged(stage, 'SimpleCommand') || !readsCode(Array.map(stage.words, wordText), folder)) {
          return Result.failVoid;
        }

        return Result.succeed<Reader>({
          index,
          stages,
        });
      });
    });
  });
};
