import { Array, Console, Effect, FileSystem, Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { CAPTURE_FOLDER_VARIABLE } from '#src/browser/spec-environment.ts';
import { runSpec } from '#src/browser/spec-run.ts';
import { readCapturedPages } from '#src/capture/capture-files.ts';
import { CAPTURE_STATES, captureSpec } from '#src/capture/capture-states.ts';
import type { CapturedPage } from '#src/capture/captured-page.ts';
import { BUDGET_FILE, performanceBudget, PerformanceBudgetFileSchema } from '#src/capture/performance-budget.ts';
import { portFlag } from '#src/commands/port-flag.ts';
import { sitePath } from '#src/package-paths.ts';
import { onFreshSite } from '#src/run/fresh-site.ts';
import { standInServerLayer } from '#src/site/stand-in-server.ts';
import { commandFailed, ToolFailed } from '#src/tools/tool-failed.ts';

/**
 * The Site's visual reference, relative to the Site's root, unless the caller picks another folder.
 */
const DEFAULT_CAPTURE_FOLDER = 'tests/visual';

/**
 * Folder of the screenshots inside the capture folder, one folder per state.
 */
const BASELINE_FOLDER = 'baseline';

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
 * Options of {@link captureState}: the baseline folder, the folder of the state's outputs and the port of its Site.
 */
interface CaptureStateOptions {
  readonly baseline: string;
  readonly outputs: string;
  readonly port: number;
}

/**
 * Captures one state on a Site of its own: its spec takes the screenshots into the state's folder of the baseline
 * and writes its measurements into its output, which this returns. A failing spec fails the capture, since a
 * reference must show every page.
 */
const captureState = Effect.fnUntraced(function* (state: (typeof CAPTURE_STATES)[number], { baseline, outputs, port }: CaptureStateOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(baseline, state.name);
  const output = path.join(outputs, state.name);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  const outcome = yield* onFreshSite(state, port, (siteOrigin) => {
    return runSpec({
      output,
      siteOrigin,
      spec: captureSpec(state),
      variables: {
        [CAPTURE_FOLDER_VARIABLE]: folder,
      },
    });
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
const captureFolder = Effect.fnUntraced(function* (out: Option.Option<string>) {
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
        return captureState(state, {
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
