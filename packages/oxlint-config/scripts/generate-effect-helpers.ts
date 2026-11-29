import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, FileSystem, Path } from 'effect';

import { renderHelperNames } from '../src/shared/lib/effect-helper-names-render.ts';
import { installedHelpers } from '../src/shared/lib/effect-installed-helpers.ts';

/**
 * Reads the helpers of the installed Effect sources and writes the tables `studio/prefer-pipe` reads to
 * `src/shared/lib/effect-helper-names.ts` (`npm run generate:effect-helpers`, which formats the file after).
 */
const generate = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const output = path.join(import.meta.dirname, '..', 'src', 'shared', 'lib', 'effect-helper-names.ts');

  const helpers = yield* installedHelpers;

  yield* fileSystem.writeFileString(output, renderHelperNames(helpers));
  yield* Console.log(`wrote ${output}`);
});

generate.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
