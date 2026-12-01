import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import { measuredModules, MODULES_FILE, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import type { CapturedPage } from '#src/features/capture/model/captured-page.ts';

/**
 * Writes the module sizes file.
 */
const encodeModuleSizes = Schema.encodeEffect(ModuleSizesFileSchema);

/**
 * Writes the module sizes of the bundle the capture measured into the performance folder `folder`, next to the budget,
 * ended by a line break, so `verify` can name the modules that grew; writes nothing when the capture measured none.
 */
export const writeModuleSizes = Effect.fn('writeModuleSizes')(function* (folder: string, captured: readonly CapturedPage[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.transposeOption(
    Option.map(measuredModules(captured), (sizes) => {
      return Effect.flatMap(encodeModuleSizes(sizes), (text) => {
        return fileSystem.writeFileString(path.join(folder, MODULES_FILE), `${text}\n`);
      });
    }),
  );
});
