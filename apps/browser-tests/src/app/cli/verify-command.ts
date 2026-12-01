import { Array, Console, Effect, FileSystem, type Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { BASELINE_FOLDER, captureFolder, captureState } from '#src/app/cli/capture-command.ts';
import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { BASELINE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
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
  readonly baseline: Option.Option<string>;
  readonly port: number;
}

/**
 * Reads the budget file.
 */
const decodeBudget = Schema.decodeEffect(PerformanceBudgetFileSchema);

/**
 * Captures every state with its spec checking the pages against the screenshots in the baseline folder, and returns
 * what the specs measured and checked.
 */
const checkedCapture = Effect.fnUntraced(function* (baseline: string, port: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const outputs = yield* fileSystem.makeTempDirectoryScoped();

  const captured = yield* Effect.forEach(
    CAPTURE_STATES,
    (state) => {
      return captureState(state, {
        outputs,
        port,
        variables: {
          [BASELINE_FOLDER_VARIABLE]: baseline,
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
 * baseline screenshot, runs axe on it and holds what the capture measured to the budget file, then prints the
 * measures and fails with everything that does not hold. Writes nothing into the capture folder.
 */
const verify = Effect.fn('verify')(
  function* ({ baseline, port, timings }: VerifyCommandOptions) {
    yield* requireFfmpegBuild;

    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const folder = yield* captureFolder(baseline);
    const budget = yield* Effect.flatMap(fileSystem.readFileString(path.join(folder, BUDGET_FILE)), decodeBudget);
    const pages = yield* checkedCapture(path.join(folder, BASELINE_FOLDER), port);

    yield* judge(pages, budget, {
      timings,
    });
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError', 'SchemaError'], commandFailed('verify')),
);

/**
 * `verify`: every page and state of the Site against its visual reference, WCAG 2.2 AA and its performance budget.
 */
export const verifyCommand = Command.make(
  'verify',
  {
    baseline: Flag.String('baseline').pipe(Flag.withDescription("Folder of the screenshots and the budget to check against (default: the Site's tests/visual)"), Flag.optional),
    port: portFlag,
    timings: Flag.Boolean('timings').pipe(Flag.withDescription('Also hold LCP, TTFB and INP to the budget, which only a quiet machine measures comparably'), Flag.withDefault(false)),
  },
  verify,
).pipe(Command.withDescription('Check every page and state of the Site against its screenshots, axe and its performance budget'), Command.provide(standInServerLayer));
