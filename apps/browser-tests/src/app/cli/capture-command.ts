import { Array, Console, Effect, FileSystem, Option, Path, Schema, Struct } from 'effect';
import { Command, Flag } from 'effect/cli';

import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { CAPTURE_FOLDER_VARIABLE, REFERENCE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { checkBundleBudget, writeBudget } from '#src/features/capture/api/budget-files.ts';
import { readCapturedPages } from '#src/features/capture/api/capture-files.ts';
import { measuredModules, MODULES_FILE, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import { CAPTURE_STATES, captureSpec } from '#src/features/capture/model/capture-states.ts';
import type { CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { performanceBudget } from '#src/features/capture/model/performance-budget.ts';
import { requireNoRebuild } from '#src/features/capture/model/site-rebuild.ts';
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
 * What `capture` is started with: whether it writes the bundle totals and module sizes only, the dev server's port, the
 * folder the capture goes to, if not the default, and the states `--state` names, if any.
 */
interface CaptureCommandOptions {
  readonly bundleOnly: boolean;
  readonly out: Option.Option<string>;
  readonly port: number;
  readonly state: readonly string[];
}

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
 * Options of {@link captureStaged}: the capture folder, the staging folder, the folder of the state's outputs and the
 * port of its Site.
 */
interface CaptureStagedOptions {
  readonly outputs: string;
  readonly port: number;
  readonly root: string;
  readonly staging: string;
}

/**
 * Captures one state into its folder of the staging folder: its spec writes the screenshots there, except the ones that
 * match the screenshot of the reference within the tolerance `verify` holds them to, which it copies from the reference
 * unchanged, so a screenshot the browser draws in two variants does not rewrite its file on every capture.
 */
const captureStaged = Effect.fnUntraced(function* (state: (typeof CAPTURE_STATES)[number], { outputs, port, root, staging }: CaptureStagedOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(staging, state.name);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  return yield* captureState(state, {
    outputs,
    port,
    variables: {
      [CAPTURE_FOLDER_VARIABLE]: folder,
      [REFERENCE_FOLDER_VARIABLE]: path.join(root, SCREENSHOTS_FOLDER),
    },
  });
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
 * Options of {@link captureStates}: the staging folder the screenshots go to and the port of the Sites.
 */
interface CaptureStatesOptions {
  readonly port: number;
  readonly root: string;
  readonly staging: string;
}

/**
 * Options of {@link promoteStaged}: the capture folder, the staging folder and whether every state was captured.
 */
interface PromoteStagedOptions {
  readonly folder: string;
  readonly isWhole: boolean;
  readonly staging: string;
}

/**
 * Moves the folder `from` to `to`, replacing what is there.
 */
const replaceFolder = Effect.fnUntraced(function* (from: string, to: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(to, {
    force: true,
    recursive: true,
  });
  yield* fileSystem.rename(from, to);
});

/**
 * Replaces the screenshots of the capture folder with the staged ones: the folder of each state captured, or, on a
 * capture of every state, the whole screenshots folder, so a state no longer captured leaves no screenshots behind.
 * Returns the screenshots folder.
 */
const promoteStaged = Effect.fnUntraced(function* (states: typeof CAPTURE_STATES, { folder, isWhole, staging }: PromoteStagedOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const screenshots = path.join(folder, SCREENSHOTS_FOLDER);

  if (isWhole) {
    yield* fileSystem.remove(screenshots, {
      force: true,
      recursive: true,
    });
  }

  yield* fileSystem.makeDirectory(screenshots, {
    recursive: true,
  });

  yield* Effect.forEach(
    states,
    (selected) => {
      return replaceFolder(path.join(staging, selected.name), path.join(screenshots, selected.name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return screenshots;
});

/**
 * A new folder inside the capture folder (so that moving from it into the screenshots folder stays on one file system) that the
 * screenshots wait in until the capture has passed, removed when the scope ends.
 */
const stagingFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  return yield* fileSystem.makeTempDirectoryScoped({
    directory: folder,
    prefix: '.staging-',
  });
});

/**
 * Captures each state into the staging folder, one state after the other, and returns what the specs measured.
 */
const captureStates = Effect.fnUntraced(function* (states: typeof CAPTURE_STATES, { port, root, staging }: CaptureStatesOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const outputs = yield* fileSystem.makeTempDirectoryScoped();

  const captured = yield* Effect.forEach(
    states,
    (selected) => {
      return captureStaged(selected, {
        outputs,
        port,
        root,
        staging,
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(captured);
});

/**
 * Fails unless the capture folder holds the bundle totals of an earlier capture, which `--bundle-only` replaces.
 */
const checkCapturedBundle = (folder: string) => {
  return Path.Path.use((path) => {
    return checkBundleBudget(path.join(folder, PERFORMANCE_FOLDER));
  });
};

/**
 * Moves the staged screenshots into the capture folder and writes the performance budget and the module sizes of the
 * bundle the capture of the states measured.
 */
const writeReferences = Effect.fnUntraced(function* (states: typeof CAPTURE_STATES, captured: readonly CapturedPage[], options: PromoteStagedOptions) {
  const path = yield* Path.Path;
  const screenshots = yield* promoteStaged(states, options);

  const budgetFolder = yield* writeBudget(path.join(options.folder, PERFORMANCE_FOLDER), {
    isWhole: options.isWhole,
    measured: performanceBudget(captured),
    states: Array.map(states, Struct.get('name')),
  });

  yield* writeModuleSizes(options.folder, captured);
  yield* Console.log(`Wrote the screenshots to ${screenshots}, and the performance budget to ${budgetFolder} with the module sizes of the bundle beside it.`);
});

/**
 * Writes only the bundle totals and the module sizes the capture measured, for a change that moves the bundle alone: the
 * screenshots and the budget of every state, whose timings a busier machine would push up, stay as they are, and the
 * staged screenshots are dropped with the staging folder.
 */
const writeBundle = Effect.fnUntraced(function* (folder: string, captured: readonly CapturedPage[]) {
  const path = yield* Path.Path;

  const budgetFolder = yield* writeBudget(path.join(folder, PERFORMANCE_FOLDER), {
    isWhole: false,
    measured: performanceBudget(captured),
    states: [],
  });

  yield* writeModuleSizes(folder, captured);
  yield* Console.log(`Wrote the bundle totals to ${budgetFolder} with the module sizes of the bundle beside it; the screenshots and the budget of every state are as they were.`);
});

/**
 * Captures every state, or the ones `--state` names, into the capture folder: replaces their screenshots and writes the
 * performance budget and the module sizes of the bundle the capture measured; with `--bundle-only`, writes the bundle
 * totals and the module sizes only. The screenshots go to a staging folder inside the capture folder and into the
 * screenshots folder only once the Site is known not to have been rebuilt meanwhile, so a failed capture leaves the
 * screenshots and the budget as they were.
 */
const capture = Effect.fn('capture')(
  function* ({ bundleOnly, out, port, state }: CaptureCommandOptions) {
    yield* requireFfmpegBuild;

    const states = yield* selectedStates(state);
    const folder = yield* captureFolder(out);

    yield* Effect.when(checkCapturedBundle(folder), Effect.succeed(bundleOnly));

    const staging = yield* stagingFolder(folder);

    const captured = yield* captureStates(states, {
      port,
      root: folder,
      staging,
    });

    yield* requireNoRebuild(captured);

    if (bundleOnly) {
      return yield* writeBundle(folder, captured);
    }

    return yield* writeReferences(states, captured, {
      folder,
      isWhole: Array.isReadonlyArrayEmpty(state),
      staging,
    });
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
    bundleOnly: Flag.Boolean('bundle-only').pipe(Flag.withDescription('Write only the bundle totals of the performance budget and the module sizes beside it, leaving the screenshots and the budget of every state as they are'), Flag.withDefault(false)),
    out: Flag.String('out').pipe(Flag.withDescription("Folder of the browser references: screenshots/ and performance/ (default: the Site's tests/browser)"), Flag.optional),
    port: portFlag,
    state: Flag.String('state').pipe(Flag.withDescription('Capture only this state, leaving the screenshots and budget files of the other states alone; repeat the flag for several (default: every state)'), Flag.atLeast(0)),
  },
  capture,
).pipe(Command.withDescription('Capture screenshots of every page and state of the Site and its performance budget'), Command.provide(standInServerLayer));
