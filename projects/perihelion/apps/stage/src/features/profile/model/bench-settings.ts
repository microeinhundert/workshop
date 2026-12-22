import { Array, Option, pipe, Result, String } from 'effect';

import type { BenchVariant } from '#src/features/profile/model/bench-variant.ts';
import { BenchSettingUnset } from '#src/features/profile/model/profile-failures.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The line the engine logs as a console command sets a variable (`ConsoleManager.cpp`), after the time and the frame:
 * the variable and the value it holds from then on, `Perihelion.Air.Haze = "0"`. It logs none for a name it does not
 * know, and `Error: <name> is read only!` for a variable it only reads.
 */
const SET_LINE = /^\[[^\]]*\]\[\s*\d+\](\S+) = "/u;

/**
 * The variable a line of a log says was set, in lower case, as the engine takes names in any; none for another line.
 */
const variableSet = (line: string) => {
  return pipe(String.match(line, SET_LINE), Option.flatMap(Array.get(1)), Option.map(String.toLowerCase));
};

/**
 * The variables a run's log says were set.
 */
const variablesSet = (log: string) => {
  return pipe(String.split(log, '\n'), Array.map(variableSet), Array.getSomes);
};

/**
 * Checks that a bench's run set every console variable of its variants, by its log. Fails with `BenchSettingUnset`,
 * naming each it did not set, since the engine passes over a name it does not know without a word and the bench would
 * then find no difference between two variants that were one.
 */
export const requireSettingsApplied = (variants: readonly BenchVariant[], log: string): Result.Result<void, BenchSettingUnset> => {
  const set = variablesSet(log);

  const names = Array.map(Array.flatten(variants), ({ name }) => {
    return name;
  });

  const unset = Array.filter(Array.dedupe(names), (name) => {
    return !Array.contains(set, String.toLowerCase(name));
  });

  if (Array.isReadonlyArrayNonEmpty(unset)) {
    return Result.fail(
      BenchSettingUnset.make({
        message: `The engine set ${spokenList(unset)} in no variant, so the times would compare the stage with itself: it knows no console variable of that name, or one it only reads. Check the spelling.`,
      }),
    );
  }

  return Result.void;
};
