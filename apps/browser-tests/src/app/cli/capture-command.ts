import { Array, Console, Effect, FileSystem, Function, Option, Path, Schema, Struct } from 'effect';
import { Command, Flag } from 'effect/cli';

import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { CAPTURE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { readCapturedPages } from '#src/features/capture/api/capture-files.ts';
import { measuredModules, MODULES_FILE, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import { CAPTURE_STATES, captureSpec } from '#src/features/capture/model/capture-states.ts';
import type { CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { BUDGET_FILE, mergedBudget, type PerformanceBudget, performanceBudget, PerformanceBudgetFileSchema } from '#src/features/capture/model/performance-budget.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { sitePath } from '#src/shared/lib/package-paths.ts';
import { commandFailed, ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The Site's browser references, relative to the Site's root, unless the caller picks another folder.
 */
const DEFAULT_CAPTURE_FOLDER = 'tests/browser';

/**
 * Folder of the screenshots inside the capture folder, one folder per state.
 */
export const SCREENSHOTS_FOLDER = 'screenshots';

/**
 * Folder of the performance budget and the module sizes of the bundle inside the capture folder.
 */
export const PERFORMANCE_FOLDER = 'performance';

/**
 * What `capture` is started with: the dev server's port, the folder the capture goes to, if not the default, and the
 * states `--state` names, if any.
 */
interface CaptureCommandOptions {
  readonly out: Option.Option<string>;
  readonly port: number;
  readonly state: readonly string[];
}

/**
 * Writes the budget file.
 */
const encodeBudget = Schema.encodeEffect(PerformanceBudgetFileSchema);

/**
 * Reads the budget file.
 */
const decodeBudget = Schema.decodeEffect(PerformanceBudgetFileSchema);

/**
 * Writes the module sizes file.
 */
const encodeModuleSizes = Schema.encodeEffect(ModuleSizesFileSchema);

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
 * Options of {@link captureScreenshots}: the screenshots folder, the folder of the state's outputs and the port of its Site.
 */
interface CaptureScreenshotsOptions {
  readonly outputs: string;
  readonly port: number;
  readonly screenshots: string;
}

/**
 * Captures one state into its folder of the screenshots folder: its spec writes the screenshots there.
 */
const captureScreenshots = Effect.fnUntraced(function* (state: (typeof CAPTURE_STATES)[number], { outputs, port, screenshots }: CaptureScreenshotsOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(screenshots, state.name);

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
 * Reads the budget file of an earlier capture, when the folder holds one.
 */
const earlierBudget = Effect.fnUntraced(function* (budgetFile: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const exists = yield* fileSystem.exists(budgetFile);

  if (!exists) {
    return Option.none<PerformanceBudget>();
  }

  const earlier = yield* Effect.flatMap(fileSystem.readFileString(budgetFile), decodeBudget);

  return Option.some(earlier);
});

/**
 * Writes the performance budget of what the capture measured into the performance folder of the capture folder, which
 * it creates if missing, ended by a line break, and returns its path. A capture of every state writes the budget it
 * measured whole; a capture of some states only (`states`) writes the totals it measured and keeps the entries of the
 * states it did not capture as they are.
 */
const writeBudget = Effect.fnUntraced(function* (folder: string, captured: readonly CapturedPage[], states: Option.Option<readonly string[]>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const budgetFile = path.join(folder, PERFORMANCE_FOLDER, BUDGET_FILE);
  const earlier = Option.isSome(states) ? yield* earlierBudget(budgetFile) : Option.none<PerformanceBudget>();
  const budget = yield* encodeBudget(mergedBudget(performanceBudget(captured), earlier, Option.getOrElse(states, Function.constant([]))));

  yield* fileSystem.makeDirectory(path.dirname(budgetFile), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(budgetFile, `${budget}\n`);

  return budgetFile;
});

/**
 * Writes the module sizes of the bundle the capture measured into the performance folder of the capture folder, next to
 * the budget, ended by a line break, so `verify` can name the modules that grew; writes nothing when the capture
 * measured none.
 */
const writeModuleSizes = Effect.fnUntraced(function* (folder: string, captured: readonly CapturedPage[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.transposeOption(
    Option.map(measuredModules(captured), (sizes) => {
      return Effect.flatMap(encodeModuleSizes(sizes), (text) => {
        return fileSystem.writeFileString(path.join(folder, PERFORMANCE_FOLDER, MODULES_FILE), `${text}\n`);
      });
    }),
  );
});

/**
 * The capture folder: the one given, or the Site's browser references.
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
 * The states named by `--state`, or every state when none is named; fails when a name is no state.
 */
const selectedStates = (names: readonly string[]) => {
  const stateNames = Array.map(CAPTURE_STATES, (state) => {
    return state.name;
  });

  const unknown = Array.difference(names, stateNames);

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return Effect.fail(
      ToolFailed.make({
        message: `No such capture state: ${Array.join(unknown, ', ')}.`,
        output: `The states are ${Array.join(stateNames, ', ')}.`,
      }),
    );
  }

  if (Array.isReadonlyArrayEmpty(names)) {
    return Effect.succeed(CAPTURE_STATES);
  }

  return Effect.succeed(
    Array.filter(CAPTURE_STATES, (state) => {
      return Array.contains(names, state.name);
    }),
  );
};

/**
 * Options of {@link captureStates}: the screenshots folder and the port of the Sites.
 */
interface CaptureStatesOptions {
  readonly isWhole: boolean;
  readonly port: number;
  readonly screenshots: string;
}

/**
 * Removes the screenshots folder of each state, which its capture then writes anew; a capture of every state removes
 * the whole screenshots folder, so a state no longer captured leaves no screenshots behind.
 */
const clearScreenshots = Effect.fnUntraced(function* (states: typeof CAPTURE_STATES, screenshots: string, isWhole: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (isWhole) {
    yield* fileSystem.remove(screenshots, {
      force: true,
      recursive: true,
    });

    return;
  }

  yield* Effect.forEach(
    states,
    (selected) => {
      return fileSystem.remove(path.join(screenshots, selected.name), {
        force: true,
        recursive: true,
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Replaces the screenshots folder of each state with a capture of it, one state after the other, and returns what the
 * specs measured.
 */
const captureStates = Effect.fnUntraced(function* (states: typeof CAPTURE_STATES, { isWhole, port, screenshots }: CaptureStatesOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const outputs = yield* fileSystem.makeTempDirectoryScoped();

  yield* clearScreenshots(states, screenshots, isWhole);

  const captured = yield* Effect.forEach(
    states,
    (selected) => {
      return captureScreenshots(selected, {
        outputs,
        port,
        screenshots,
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(captured);
});

/**
 * Captures every state, or the ones `--state` names, into the capture folder: replaces their screenshots and writes the
 * performance budget the capture measured.
 */
const capture = Effect.fn('capture')(
  function* ({ out, port, state }: CaptureCommandOptions) {
    yield* requireFfmpegBuild;

    const path = yield* Path.Path;
    const states = yield* selectedStates(state);
    const folder = yield* captureFolder(out);
    const screenshots = path.join(folder, SCREENSHOTS_FOLDER);

    const isWhole = Array.isReadonlyArrayEmpty(state);

    const captured = yield* captureStates(states, {
      isWhole,
      port,
      screenshots,
    });

    const budgetFile = yield* writeBudget(folder, captured, isWhole ? Option.none() : Option.some(Array.map(states, Struct.get('name'))));

    yield* writeModuleSizes(folder, captured);
    yield* Console.log(`Wrote the screenshots to ${screenshots}, and the performance budget to ${budgetFile} with the module sizes of the bundle beside it.`);
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError', 'SchemaError'], commandFailed('capture')),
);

/**
 * `capture`: the Site's browser references, its screenshots and performance budget, from every page and state at every
 * capture width.
 */
export const captureCommand = Command.make(
  'capture',
  {
    out: Flag.String('out').pipe(Flag.withDescription("Folder of the browser references: screenshots/ and performance/ (default: the Site's tests/browser)"), Flag.optional),
    port: portFlag,
    state: Flag.String('state').pipe(Flag.withDescription('Capture only this state, leaving the screenshots and budget entries of the other states alone; repeat the flag for several (default: every state)'), Flag.atLeast(0)),
  },
  capture,
).pipe(Command.withDescription('Capture screenshots of every page and state of the Site and its performance budget'), Command.provide(standInServerLayer));
