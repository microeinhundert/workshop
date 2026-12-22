import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { GeneratorSourceUnreadable } from '#src/shared/model/content-failures.ts';
import { registeredSteps } from '#src/shared/model/generator-steps.ts';

/**
 * The text of every C++ source below a folder, in the order of their paths: a step registers itself in its source, so
 * the headers are not read.
 */
const cppSourcesIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const files = pipe(entries, Array.filter(String.endsWith('.cpp')), Array.sort(String.Order));

  return yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.readFileString(path.join(folder, file));
    },
    {
      concurrency: 1,
    },
  );
});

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
