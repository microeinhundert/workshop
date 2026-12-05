import { programName, unwrap, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option } from 'effect';

import { fedRun, type InterpreterRun, interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';

/**
 * The programs that supply the code or the arguments of the command they run from their own input: `xargs` and
 * `parallel` append what they read to the command's arguments (`xargs -0 python3 -c`), and a `coproc` hands the shell's
 * writes to the descriptor `${COPROC[1]}` to the command as its input.
 */
const SUPPLYING_PROGRAMS = ['xargs', 'coproc', 'parallel'];

/**
 * Whether a command behind the given wrappers is supplied its code by one of them (`SUPPLYING_PROGRAMS`).
 */
export const isSupplied = (wrappers: readonly Wrapper[]) => {
  return Array.some(wrappers, ({ argv }) => {
    return Option.exists(Array.head(argv), (program) => {
      return Array.contains(SUPPLYING_PROGRAMS, programName(program));
    });
  });
};

/**
 * What a command with the given words runs if it is a language interpreter, behind the prefix programs the shell walk
 * unwraps (`stdbuf`, `ionice`, `uv run`, `npx`, …): the same list the walk reads. A run an `xargs` or a `coproc` supplies
 * reads its code from its input. A command that runs a script given as a string (`sh -c`) runs none here.
 */
export const wordsRun = (words: readonly string[], folder: string): Option.Option<InterpreterRun> => {
  const unwrapped = unwrap(words);

  if (unwrapped.runs !== 'command') {
    return Option.none();
  }

  const run = Option.flatMap(Array.head(unwrapped.argv), (program) => {
    return interpreterRun(program, Array.drop(unwrapped.argv, 1), folder);
  });

  if (isSupplied(unwrapped.wrappers)) {
    return Option.map(run, fedRun);
  }

  return run;
};
