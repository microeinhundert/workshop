import { type Path, Schema } from 'effect';
import { Command } from 'effect/cli';

import { captureCommand, PERFORMANCE_FOLDER } from '#src/app/cli/capture-command.ts';
import { ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import { BUDGET_FOLDER, STATE_BUDGETS_FOLDER } from '#src/features/capture/model/performance-budget.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';

/**
 * The `capture` command line, run on the given arguments with the ffmpeg build `ffmpeg` says.
 */
export const capture = (args: readonly string[], ffmpeg: PlaywrightBehaviour = 'installed') => {
  return withPlaywright(
    ffmpeg,
    Command.runWith(captureCommand, {
      version: '0.0.0',
    })(args),
  );
};

/**
 * The performance folder of a capture folder.
 */
export const performanceFolder = (path: Path.Path, folder: string) => {
  return path.join(folder, PERFORMANCE_FOLDER);
};

/**
 * The budget folder of a capture folder.
 */
export const budgetFolder = (path: Path.Path, folder: string) => {
  return path.join(performanceFolder(path, folder), BUDGET_FOLDER);
};

/**
 * The folder of the state budget files in a capture folder.
 */
export const statesFolder = (path: Path.Path, folder: string) => {
  return path.join(budgetFolder(path, folder), STATE_BUDGETS_FOLDER);
};

/**
 * Reads the module sizes file a capture wrote.
 */
export const decodeModuleSizes = Schema.decodeEffect(ModuleSizesFileSchema);
