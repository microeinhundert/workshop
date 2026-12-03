import { Array, Console, Effect, FileSystem, Function, Option, Path, Record, Schema, Struct } from 'effect';
import { Command, Flag } from 'effect/cli';

import { captureFolder, captureState, PERFORMANCE_FOLDER, SCREENSHOTS_FOLDER, selectedStates } from '#src/app/cli/capture-command.ts';
import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { BASELINE_FOLDER_VARIABLE, PAGES_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { readBudget } from '#src/features/capture/api/budget-files.ts';
import { measuredModules, moduleGrowth, MODULES_FILE, type ModuleSizes, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import type { CAPTURE_STATES } from '#src/features/capture/model/capture-states.ts';
import type { CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { type PerformanceBudget, performanceBudget } from '#src/features/capture/model/performance-budget.ts';
import { requireNoRebuild } from '#src/features/capture/model/site-rebuild.ts';
import { parseSelection, restrictBudget, selectedPages, type StateSelection } from '#src/features/capture/model/state-selection.ts';
import { measuredSummary, type VerificationOptions, verificationProblems } from '#src/features/capture/model/verification.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { commandFailed, ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What `verify` is started with: the dev server's port, the capture folder it checks against, if not the default,
 * the states `--state` names, if any, and whether the timings count.
 */
interface VerifyCommandOptions {
  readonly port: Option.Option<number>;
  readonly references: Option.Option<string>;
  readonly state: readonly string[];
  readonly timings: boolean;
}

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

  return ['Modules that grew since the capture (bytes of their minified code):', ...grown];
};

/**
 * Options of {@link checkedCapture}: the screenshots folder, the port, the states to capture and what was selected of
 * them.
 */
interface CheckedCaptureOptions {
  readonly port: Option.Option<number>;
  readonly screenshots: string;
  readonly selections: readonly StateSelection[];
  readonly states: typeof CAPTURE_STATES;
}

/**
 * Captures the states with their specs checking the pages against the screenshots in the screenshots folder, and returns
 * what the specs measured and checked. A state of which only pages were selected is told which.
 */
const checkedCapture = Effect.fnUntraced(function* ({ port, screenshots, selections, states }: CheckedCaptureOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const outputs = yield* fileSystem.makeTempDirectoryScoped();

  const captured = yield* Effect.forEach(
    states,
    (state) => {
      return captureState(state, {
        outputs,
        port,
        variables: {
          [BASELINE_FOLDER_VARIABLE]: screenshots,
          ...Option.match(selectedPages(selections, state.name), {
            onNone: Function.constant({}),
            onSome: (pages) => {
              return {
                [PAGES_VARIABLE]: Array.join(pages, ','),
              };
            },
          }),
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
 * Fails when a page a selection names was not captured: no load or interaction of that name.
 */
const requireSelectedPages = (pages: readonly CapturedPage[], selections: readonly StateSelection[]) => {
  const measured = performanceBudget(pages);

  const missing = Array.filter(selections, ({ folder, page }) => {
    return Option.exists(page, (name) => {
      return !Record.has(measured.loads, `${folder}/${name}`) && !Record.has(measured.interactions, `${folder}/${name}`);
    });
  });

  if (Array.isReadonlyArrayEmpty(missing)) {
    return Effect.void;
  }

  return Effect.fail(
    ToolFailed.make({
      message: `No such page: ${Array.join(
        Array.map(missing, ({ folder, page }) => {
          return `${folder}/${Option.getOrElse(page, Function.constant(''))}`;
        }),
        ', ',
      )}.`,
      output: 'A page is the name its spec records, as in the budget: library/viewer-failed.',
    }),
  );
};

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
 * What `verify` says of a partial run: which states it verified, and that the bundle totals are left out when pages
 * were selected. Nothing for a run of every state.
 */
const scopeNotes = (state: readonly string[], wholeBundle: boolean): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(state)) {
    return [];
  }

  const verified = `Verified only ${Array.join(state, ', ')}: the budget of the other states is not held.`;

  if (wholeBundle) {
    return [verified];
  }

  return [verified, 'The bundle totals are not checked: only some pages were loaded.'];
};

/**
 * Captures the selected states against the references and checks the capture is whole and every selected page is in
 * it; returns what it measured and whether it holds the bundle totals (not when only some pages were loaded).
 */
const verifiedCapture = Effect.fnUntraced(function* (folder: string, selections: readonly StateSelection[], port: Option.Option<number>) {
  const path = yield* Path.Path;
  const states = yield* selectedStates(Array.map(selections, Struct.get('folder')));

  const pages = yield* checkedCapture({
    port,
    screenshots: path.join(folder, SCREENSHOTS_FOLDER),
    selections,
    states,
  });

  yield* requireNoRebuild(pages);
  yield* requireSelectedPages(pages, selections);

  return {
    bundle: Array.every(states, (selected) => {
      return Option.isNone(selectedPages(selections, selected.name));
    }),
    pages,
  };
});

/**
 * Captures every state, or the ones `--state` names, against the capture folder: compares every page and state at every
 * capture width with its screenshot, runs axe on it and holds what the capture measured to the budget (of the selected
 * states only, with `--state`), then prints the measures and fails with everything that does not hold. Writes nothing
 * into the capture folder.
 */
const verify = Effect.fn('verify')(
  function* ({ port, references, state, timings }: VerifyCommandOptions) {
    yield* requireFfmpegBuild;

    const path = yield* Path.Path;
    const folder = yield* captureFolder(references);
    const performance = path.join(folder, PERFORMANCE_FOLDER);
    const selections = Array.map(state, parseSelection);
    const stored = yield* readBudget(performance);
    const earlierModules = yield* capturedModules(performance);
    const { bundle, pages } = yield* verifiedCapture(folder, selections, port);

    yield* Console.log(Array.join([...scopeNotes(state, bundle), ...growthReport(earlierModules, pages)], '\n'));
    yield* judge(pages, restrictBudget(stored, selections), {
      bundle,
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
    state: Flag.String('state').pipe(Flag.withDescription('Verify only this state, or only <state>/<page> of it; repeat the flag for several (default: every state). The budget of the states left out is not held'), Flag.atLeast(0)),
    timings: Flag.Boolean('timings').pipe(Flag.withDescription('Also hold LCP, TTFB and INP to the budget, which only a quiet machine measures comparably'), Flag.withDefault(false)),
  },
  verify,
).pipe(Command.withDescription('Check every page and state of the Site against its screenshots, axe and its performance budget'), Command.provide(standInServerLayer));
