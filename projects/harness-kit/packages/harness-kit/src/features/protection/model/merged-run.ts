import { Array, Option } from 'effect';

import type { InterpreterRun } from '#src/features/protection/model/interpreter-runs.ts';

/**
 * The one run that holds what every given run holds: the program of the first, the inline code and the scripts of all
 * of them, reading its input if any does; none for no run. Which of the commands a launcher may run it does run is
 * unknown, so each is read, and a guard that finds a protected file in any of them answers.
 */
export const mergedRun = (runs: readonly InterpreterRun[]): Option.Option<InterpreterRun> => {
  return Option.map(Array.head(runs), (first) => {
    const inline = Array.flatMap(runs, (run) => {
      return Option.toArray(run.inline);
    });

    return {
      ...first,
      inline: Array.match(inline, {
        onEmpty: Option.none<string>,
        onNonEmpty: (codes) => {
          return Option.some(Array.join(codes, '\n'));
        },
      }),
      scripts: Array.dedupe(
        Array.flatMap(runs, ({ scripts }) => {
          return scripts;
        }),
      ),
      stdin: Array.some(runs, ({ stdin }) => {
        return stdin;
      }),
    };
  });
};
