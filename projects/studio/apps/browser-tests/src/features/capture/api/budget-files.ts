import { Array, Effect, FileSystem, Function, Path, pipe, Schema, String } from 'effect';

import { BUDGET_FOLDER, BUNDLE_FILE, BundleBudgetFileSchema, joinedBudget, type PerformanceBudget, STATE_BUDGETS_FOLDER, stateBudget, StateBudgetFileSchema } from '#src/features/capture/model/performance-budget.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Writes the bundle totals file.
 */
const encodeBundle = Schema.encodeEffect(BundleBudgetFileSchema);

/**
 * Reads the bundle totals file.
 */
const decodeBundle = Schema.decodeEffect(BundleBudgetFileSchema);

/**
 * Writes a state budget file.
 */
const encodeState = Schema.encodeEffect(StateBudgetFileSchema);

/**
 * Reads a state budget file.
 */
const decodeState = Schema.decodeEffect(StateBudgetFileSchema);

/**
 * Writes the bundle totals file into the budget folder, ended by a line break.
 */
const writeBundleBudget = Effect.fnUntraced(function* (budgetFolder: string, bundle: PerformanceBudget['bundle']) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* encodeBundle(bundle);

  yield* fileSystem.writeFileString(path.join(budgetFolder, BUNDLE_FILE), `${text}\n`);
});

/**
 * Writes the budget file of each of the `states` into the folder of the state files, each ended by a line break.
 */
const writeStateBudgets = Effect.fnUntraced(function* (statesFolder: string, measured: PerformanceBudget, states: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* pipe(
    states,
    Effect.forEach(
      (state) => {
        return Effect.flatMap(encodeState(stateBudget(measured, state)), (text) => {
          return fileSystem.writeFileString(path.join(statesFolder, `${state}.json`), `${text}\n`);
        });
      },
      {
        concurrency: 1,
        discard: true,
      },
    ),
  );
});

/**
 * What {@link writeBudget} writes: the measured budget, the states it was captured of and whether those are all of them.
 */
interface WriteBudgetOptions {
  readonly isWhole: boolean;
  readonly measured: PerformanceBudget;
  readonly states: readonly string[];
}

/**
 * Writes the performance budget of what a capture measured into the budget folder of the performance folder `folder`, each file
 * ended by a line break: the bundle totals and the budget of each of the `states` captured, which replaces that state's
 * file and leaves the file of every other state as it is. A capture of every state removes the budget folder first, so
 * a state no longer captured leaves no file behind. Returns the budget folder.
 */
export const writeBudget = Effect.fn('writeBudget')(function* (folder: string, { isWhole, measured, states }: WriteBudgetOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const budgetFolder = path.join(folder, BUDGET_FOLDER);
  const statesFolder = path.join(budgetFolder, STATE_BUDGETS_FOLDER);

  if (isWhole) {
    yield* fileSystem.remove(budgetFolder, {
      force: true,
      recursive: true,
    });
  }

  yield* fileSystem.makeDirectory(statesFolder, {
    recursive: true,
  });

  yield* writeBundleBudget(budgetFolder, measured.bundle);
  yield* writeStateBudgets(statesFolder, measured, states);

  return budgetFolder;
});

/**
 * Fails unless the budget folder of the performance folder `folder` holds the bundle totals of an earlier capture, which
 * a capture of the bundle totals alone (`capture --bundle-only`) replaces while it keeps the budget of every state.
 */
export const checkBundleBudget = Effect.fn('checkBundleBudget')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const bundleFile = path.join(folder, BUDGET_FOLDER, BUNDLE_FILE);

  yield* fileSystem.exists(bundleFile).pipe(
    Effect.filterOrFail(Function.identity, () => {
      return ToolFailed.make({
        message: `--bundle-only replaces the bundle totals of an earlier capture, and ${bundleFile} does not exist.`,
        output: 'Capture without --bundle-only first.',
      });
    }),
  );
});

/**
 * Reads the performance budget from the budget folder of the performance folder `folder`: the bundle totals and every state's file, in
 * the order of their names.
 */
export const readBudget = Effect.fn('readBudget')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const budgetFolder = path.join(folder, BUDGET_FOLDER);
  const statesFolder = path.join(budgetFolder, STATE_BUDGETS_FOLDER);
  const bundle = yield* Effect.flatMap(fileSystem.readFileString(path.join(budgetFolder, BUNDLE_FILE)), decodeBundle);
  const files = yield* fileSystem.readDirectory(statesFolder);

  const states = yield* pipe(
    files,
    Array.filter(String.endsWith('.json')),
    Array.sort(String.Order),
    Effect.forEach(
      (file) => {
        return Effect.flatMap(fileSystem.readFileString(path.join(statesFolder, file)), decodeState);
      },
      {
        concurrency: 1,
      },
    ),
  );

  return joinedBudget(bundle, states);
});
