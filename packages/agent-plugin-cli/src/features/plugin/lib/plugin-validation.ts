import { Effect, type FileSystem, type Path } from 'effect';

import { readPlugin } from '#src/features/plugin/lib/plugin-reading.ts';
import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import type { Platform } from '#src/features/plugin/model/platform.ts';
import { checkPlugin } from '#src/features/plugin/model/plugin-check.ts';
import type { CheckedPlugin } from '#src/features/plugin/model/plugin-report.ts';
import type { ValidationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * How plugins are validated: the platforms they may be for, and how each is checked.
 */
export interface ValidateOptions extends CheckOptions {
  readonly platforms: readonly Platform[];
}

/**
 * Reads and checks one plugin folder.
 */
const validateFolder = Effect.fnUntraced(function* (folder: string, options: ValidateOptions): Effect.fn.Return<CheckedPlugin, ValidationFailed, FileSystem.FileSystem | Path.Path> {
  const snapshot = yield* readPlugin(folder);

  return {
    folder,
    report: checkPlugin(snapshot, options.platforms, options),
  };
});

/**
 * Checks plugin folders in the order given, without changing their files or reaching a connected service. A folder
 * that cannot be read stops the run; a plugin that breaks a rule is reported, never thrown.
 */
export const validatePlugins = Effect.fn('validatePlugins')(function* (folders: readonly string[], options: ValidateOptions) {
  return yield* Effect.forEach(
    folders,
    (folder) => {
      return validateFolder(folder, options);
    },
    {
      concurrency: 1,
    },
  );
});
