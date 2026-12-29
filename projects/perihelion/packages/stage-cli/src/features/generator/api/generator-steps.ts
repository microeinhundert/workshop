import { Array, Effect } from 'effect';

import { GeneratorSourceUnreadable } from '#src/features/generator/model/content-failures.ts';
import { registeredSteps } from '#src/features/generator/model/generator-steps.ts';
import { cppSourcesIn } from '#src/shared/api/cpp-sources.ts';

/**
 * The steps the Generator registers, by name in the order of their names, read from the C++ sources below the folder
 * that register them, so that the command line knows them before the engine starts and no document has to list them.
 * Fails with `GeneratorSourceUnreadable` where the sources cannot be read, and where none registers a step.
 */
export const generatorSteps = Effect.fn('generatorSteps')(function* (sources: string) {
  const texts = yield* cppSourcesIn(sources).pipe(
    Effect.mapError((cause) => {
      return GeneratorSourceUnreadable.make({
        message: `The Generator's sources in ${sources} could not be read: ${cause.message}`,
      });
    }),
  );

  const steps = registeredSteps(texts);

  if (!Array.isReadonlyArrayNonEmpty(steps)) {
    return yield* GeneratorSourceUnreadable.make({
      message: `No source in ${sources} registers a step of the Generator with PERIHELION_GENERATOR_STEP.`,
    });
  }

  return steps;
});
