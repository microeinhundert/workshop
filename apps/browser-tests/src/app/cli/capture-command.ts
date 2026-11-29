import { Array, Console, Effect, FileSystem, Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { CAPTURE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { readCapturedPages } from '#src/features/capture/api/capture-files.ts';
import { CAPTURE_STATES, captureSpec } from '#src/features/capture/model/capture-states.ts';
import type { CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { BUDGET_FILE, performanceBudget, PerformanceBudgetFileSchema } from '#src/features/capture/model/performance-budget.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { sitePath } from '#src/shared/lib/package-paths.ts';
import { commandFailed, ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The Site's visual reference, relative to the Site's root, unless the caller picks another folder.
 */
const DEFAULT_CAPTURE_FOLDER = 'tests/visual';

/**
 * Folder of the screenshots inside the capture folder, one folder per state.
 */
export const BASELINE_FOLDER = 'baseline';

/**
 * What `capture` is started with: the dev server's port and the folder the capture goes to, if not the default.
 */
interface CaptureCommandOptions {
  readonly out: Option.Option<string>;
  readonly port: number;
}

/**
 * Writes the budget file.
 */
const encodeBudget = Schema.encodeEffect(PerformanceBudgetFileSchema);

/**
 * Options of {@link captureState}: the folder its run's outputs go to, the dev server's port, and the variables that
 * tell its spec whether to write its screenshots or compare them.
 */
interface CaptureStateOptions {
  readonly outputs: string;
  readonly port: number;
  readonly variables: {
    readonly [key: string]: string;
  };
}

/**
 * Captures one state on a Site of its own and returns what its spec measured and checked, which it writes into its
 * output. A failing spec fails the capture, since a reference or a verification must reach every page.
 */
export const captureState = Effect.fnUntraced(function* (state: (typeof CAPTURE_STATES)[number], { outputs, port, variables }: CaptureStateOptions) {
  const path = yield* Path.Path;
  const siteSpecs = yield* SiteSpecs;
  const output = path.join(outputs, state.name);

  const outcome = yield* siteSpecs.run(state, port, {
    output,
    spec: captureSpec(state),
    variables,
  });

  if (Option.isSome(outcome.failure)) {
    return yield* ToolFailed.make({
      message: `The capture of ${state.name} failed: ${outcome.failure.value}`,
      output: '',
    });
  }

  yield* Console.log(`Captured ${state.name}.`);

  return yield* readCapturedPages(output);
});

/**
 * Options of {@link captureBaseline}: the baseline folder, the folder of the state's outputs and the port of its Site.
 */
interface CaptureBaselineOptions {
  readonly baseline: string;
  readonly outputs: string;
  readonly port: number;
}

/**
 * Captures one state into its folder of the baseline: its spec writes the screenshots there.
 */
const captureBaseline = Effect.fnUntraced(function* (state: (typeof CAPTURE_STATES)[number], { baseline, outputs, port }: CaptureBaselineOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(baseline, state.name);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  return yield* captureState(state, {
    outputs,
    port,
    variables: {
      [CAPTURE_FOLDER_VARIABLE]: folder,
    },
  });
});

/**
 * Writes the performance budget of what the capture measured into the capture folder, ended by a line break, and
 * returns its path.
 */
const writeBudget = Effect.fnUntraced(function* (folder: string, captured: readonly CapturedPage[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const budget = yield* encodeBudget(performanceBudget(captured));
  const budgetFile = path.join(folder, BUDGET_FILE);

  yield* fileSystem.writeFileString(budgetFile, `${budget}\n`);

  return budgetFile;
});

/**
 * The capture folder: the one given, or the Site's visual reference.
 */
export const captureFolder = Effect.fnUntraced(function* (out: Option.Option<string>) {
  const path = yield* Path.Path;

  return yield* Option.match(out, {
    onNone: () => {
      return sitePath(DEFAULT_CAPTURE_FOLDER);
    },
    onSome: (given) => {
      return Effect.succeed(path.resolve(given));
    },
  });
});

/**
 * Captures every state into the capture folder: replaces its screenshots and writes the performance budget the
 * capture measured.
 */
const capture = Effect.fn('capture')(
  function* ({ out, port }: CaptureCommandOptions) {
    yield* requireFfmpegBuild;

    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const folder = yield* captureFolder(out);
    const baseline = path.join(folder, BASELINE_FOLDER);
    const outputs = yield* fileSystem.makeTempDirectoryScoped();

    yield* fileSystem.remove(baseline, {
      force: true,
      recursive: true,
    });

    const captured = yield* Effect.forEach(
      CAPTURE_STATES,
      (state) => {
        return captureBaseline(state, {
          baseline,
          outputs,
          port,
        });
      },
      {
        concurrency: 1,
      },
    );

    const budgetFile = yield* writeBudget(folder, Array.flatten(captured));

    yield* Console.log(`Wrote the screenshots to ${baseline} and the performance budget to ${budgetFile}.`);
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError', 'SchemaError'], commandFailed('capture')),
);

/**
 * `capture`: the Site's visual reference and performance budget, from every page and state at every capture width.
 */
export const captureCommand = Command.make(
  'capture',
  {
    out: Flag.String('out').pipe(Flag.withDescription("Folder of the screenshots and the budget (default: the Site's tests/visual)"), Flag.optional),
    port: portFlag,
  },
  capture,
).pipe(Command.withDescription('Capture screenshots of every page and state of the Site and its performance budget'), Command.provide(standInServerLayer));
