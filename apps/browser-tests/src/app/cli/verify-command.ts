import { Array, Console, Effect, FileSystem, Option, Path, Record, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { captureFolder, captureState, PERFORMANCE_FOLDER, SCREENSHOTS_FOLDER } from '#src/app/cli/capture-command.ts';
import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { BASELINE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { measuredModules, moduleGrowth, MODULES_FILE, type ModuleSizes, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import { CAPTURE_STATES } from '#src/features/capture/model/capture-states.ts';
import type { CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { BUDGET_FILE, type PerformanceBudget, PerformanceBudgetFileSchema } from '#src/features/capture/model/performance-budget.ts';
import { measuredSummary, type VerificationOptions, verificationProblems } from '#src/features/capture/model/verification.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { commandFailed, ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What `verify` is started with: the dev server's port, the capture folder it checks against, if not the default,
 * and whether the timings count.
 */
interface VerifyCommandOptions extends VerificationOptions {
  readonly port: number;
  readonly references: Option.Option<string>;
}

/**
 * Reads the budget file.
 */
const decodeBudget = Schema.decodeEffect(PerformanceBudgetFileSchema);

/**
 * Reads the module sizes file.
 */
const decodeModuleSizes = Schema.decodeEffect(ModuleSizesFileSchema);

/**
 * Reads the module sizes of the capture in the performance folder, when it holds them.
 */
const capturedModules = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const modulesFile = path.join(folder, MODULES_FILE);

  const exists = yield* fileSystem.exists(modulesFile);

  if (!exists) {
    return Option.none<ModuleSizes>();
  }

  const sizes = yield* Effect.flatMap(fileSystem.readFileString(modulesFile), decodeModuleSizes);

  return Option.some(sizes);
});

/**
 * What `verify` says of the bundle's modules: every module that grew since the capture, the largest growth first, or
 * that none did, or that the capture folder holds no module sizes to compare with. It names where the scripts grew,
 * whose budget names only their total.
 */
const growthReport = (earlier: Option.Option<ModuleSizes>, pages: readonly CapturedPage[]): readonly string[] => {
  if (Option.isNone(earlier)) {
    return [`The capture folder holds no ${MODULES_FILE} to compare the bundle's modules with; capture writes it.`];
  }

  const grown = moduleGrowth(earlier.value, Option.getOrElse(measuredModules(pages), Record.empty));

  if (Array.isReadonlyArrayEmpty(grown)) {
    return ['No module of the bundle grew since the capture.'];
  }

  return ['Modules that grew since the capture (bytes of their code before minifying):', ...grown];
};

/**
 * Captures every state with its spec checking the pages against the screenshots in the screenshots folder, and returns
 * what the specs measured and checked.
 */
const checkedCapture = Effect.fnUntraced(function* (screenshots: string, port: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const outputs = yield* fileSystem.makeTempDirectoryScoped();

  const captured = yield* Effect.forEach(
    CAPTURE_STATES,
    (state) => {
      return captureState(state, {
        outputs,
        port,
        variables: {
          [BASELINE_FOLDER_VARIABLE]: screenshots,
        },
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(captured);
});

/**
 * Prints what the capture measured beside the budget, then fails with everything that does not hold.
 */
const judge = Effect.fnUntraced(function* (pages: readonly CapturedPage[], budget: PerformanceBudget, options: VerificationOptions) {
  yield* Console.log(Array.join(measuredSummary(pages, budget), '\n'));

  const problems: readonly string[] = verificationProblems(pages, budget, options);

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* ToolFailed.make({
      message: 'The Site does not hold to its screenshots, axe or its performance budget:',
      output: Array.join(problems, '\n'),
    });
  }

  return yield* Console.log('Every page matches its screenshots, passes axe and keeps within the budget.');
});

/**
 * Captures every state against the capture folder: compares every page and state at every capture width with its
 * screenshot, runs axe on it and holds what the capture measured to the budget file, then prints the
 * measures and fails with everything that does not hold. Writes nothing into the capture folder.
 */
const verify = Effect.fn('verify')(
  function* ({ port, references, timings }: VerifyCommandOptions) {
    yield* requireFfmpegBuild;

    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const folder = yield* captureFolder(references);
    const performance = path.join(folder, PERFORMANCE_FOLDER);
    const budget = yield* Effect.flatMap(fileSystem.readFileString(path.join(performance, BUDGET_FILE)), decodeBudget);
    const earlierModules = yield* capturedModules(performance);
    const pages = yield* checkedCapture(path.join(folder, SCREENSHOTS_FOLDER), port);

    yield* Console.log(Array.join(growthReport(earlierModules, pages), '\n'));
    yield* judge(pages, budget, {
      timings,
    });
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError', 'SchemaError'], commandFailed('verify')),
);

/**
 * `verify`: every page and state of the Site against its screenshots, WCAG 2.2 AA and its performance budget.
 */
export const verifyCommand = Command.make(
  'verify',
  {
    port: portFlag,
    references: Flag.String('references').pipe(Flag.withDescription("Folder of the browser references to check against: screenshots/ and performance/ (default: the Site's tests/browser)"), Flag.optional),
    timings: Flag.Boolean('timings').pipe(Flag.withDescription('Also hold LCP, TTFB and INP to the budget, which only a quiet machine measures comparably'), Flag.withDefault(false)),
  },
  verify,
).pipe(Command.withDescription('Check every page and state of the Site against its screenshots, axe and its performance budget'), Command.provide(standInServerLayer));
