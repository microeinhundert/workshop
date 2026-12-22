import { Array, pipe, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

import { GeneratorStepUnknown } from '#src/shared/model/content-failures.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The line of a step's C++ source that registers it with the Generator (`Kernel/GeneratorStep.h`):
 * `PERIHELION_GENERATOR_STEP(<name>, <order>)`, or `PERIHELION_GENERATOR_STEP(<name>, <order>, <need>, …)` with the
 * steps it needs, at the start of the line, followed by the step's body; its arguments as one text.
 */
const StepRegistrationLine = Schema.String.pipe(Schema.decodeTo(Schema.TemplateLiteralParser(['PERIHELION_GENERATOR_STEP(', Schema.String, ')']), SchemaTransformation.passthroughSupertype()));

/**
 * Reads a line as a step's registration, none where it is not one.
 */
const decodeStepRegistrationLine = Schema.decodeOption(StepRegistrationLine);

/**
 * The steps the C++ sources register with the Generator, by name in the order of their names (the Generator refuses to
 * run where two share one).
 */
export const registeredSteps = (sources: readonly string[]) => {
  return pipe(
    Array.flatMap(sources, String.split('\n')),
    Array.map((line) => {
      return decodeStepRegistrationLine(line);
    }),
    Array.getSomes,
    Array.map((parts) => {
      return Array.headNonEmpty(String.split(Tuple.get(parts, 1), ', '));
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
 * The steps named for `--only`, joined by commas, once each is a step the Generator registers. Fails with
 * `GeneratorStepUnknown` where any is not, naming each such name and the steps there are, so that the engine does not
 * start only to refuse it.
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
