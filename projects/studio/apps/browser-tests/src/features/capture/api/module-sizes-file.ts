import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import { measuredModules, MODULES_FILE, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import type { CapturedPage } from '#src/features/capture/model/captured-page.ts';

/**
 * Writes the module sizes file.
 */
const encodeModuleSizes = Schema.encodeEffect(ModuleSizesFileSchema);

/**
 * Writes the module sizes of the bundle the capture measured into the performance folder `folder`, next to the budget,
 * ended by a line break, so `verify` can name the modules that grew. When the capture measured none, a capture of every
 * state (`isWhole`) removes the file of an earlier capture, so `verify` compares with no stale sizes, and a capture of
 * some states leaves it as it is.
 */
export const writeModuleSizes = Effect.fn('writeModuleSizes')(function* (folder: string, captured: readonly CapturedPage[], isWhole: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const modulesFile = path.join(folder, MODULES_FILE);

  yield* Option.match(measuredModules(captured), {
    onNone: () => {
      return Effect.when(
        fileSystem.remove(modulesFile, {
          force: true,
        }),
        Effect.succeed(isWhole),
      );
    },
    onSome: (sizes) => {
      return Effect.flatMap(encodeModuleSizes(sizes), (text) => {
        return fileSystem.writeFileString(modulesFile, `${text}\n`);
      });
    },
  });
});
