import { Array, Option, pipe, Result, String } from 'effect';

import { GeneratorStepUnknown } from '#src/features/generator/model/content-failures.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * Where a C++ source registers a step with the Generator (`Kernel/GeneratorStep.h`):
 * `PERIHELION_GENERATOR_STEP(<name>, <order>)`, or `PERIHELION_GENERATOR_STEP(<name>, <order>, <need>, …)` with the
 * steps it needs, at the start of a line, indented or not, and over one line or several. The macro's
 * definition and a comment that names it behind `*` or `//` start with other text, so they are none.
 */
const REGISTRATION = /^[\t ]*PERIHELION_GENERATOR_STEP\s*\(\s*(?<name>\w+)/gmu;

/**
 * The steps the C++ sources register with the Generator, by name in the
 * order of their names (the Generator refuses to run where two share one).
 */
export const registeredSteps = (sources: readonly string[]) => {
  return pipe(
    Array.flatMap(sources, (source) => {
      return Array.fromIterable(String.matchAll(source, REGISTRATION));
    }),
    Array.flatMap(({ groups }) => {
      return Option.toArray(Option.fromUndefinedOr(groups?.name));
    }),
    Array.sort(String.Order),
  );
};

/**
 * Whether a name selects a step, as the Generator matches `-Only=`: without regard to case.
 */
const isNameOf = (name: string) => {
  return (step: string) => {
    return String.toLowerCase(step) === String.toLowerCase(name);
  };
};

/**
 * The steps named for `--only`, joined by commas, once each is a step the Generator
 * registers. Fails with `GeneratorStepUnknown` where any is not, naming each such
 * name and the steps there are, so that the engine does not start only to refuse it.
 */
export const requireRegisteredSteps = (only: string, steps: readonly [string, ...string[]]): Result.Result<string, GeneratorStepUnknown> => {
  const unknown = Array.filter(String.split(only, ','), (name) => {
    return !Array.some(steps, isNameOf(name));
  });

  if (!Array.isReadonlyArrayNonEmpty(unknown)) {
    return Result.succeed(only);
  }

  const named = Array.isReadonlyArrayEmpty(Array.tailNonEmpty(unknown)) ? 'step named' : 'steps named';

  return Result.fail(
    GeneratorStepUnknown.make({
      message: `The Generator has no ${named} ${spokenList(unknown)}: its steps are ${spokenList(steps)} (\`npm run unreal:generate -- --list\`).`,
    }),
  );
};
