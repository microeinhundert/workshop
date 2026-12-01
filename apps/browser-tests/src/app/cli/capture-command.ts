import { Array, Console, Effect, FileSystem, Option, Path, Struct } from 'effect';
import { Command, Flag } from 'effect/cli';

import { portFlag } from '#src/app/cli/port-flag.ts';
import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { CAPTURE_FOLDER_VARIABLE, REFERENCE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { writeBudget } from '#src/features/capture/api/budget-files.ts';
import { readCapturedPages } from '#src/features/capture/api/capture-files.ts';
import { CAPTURE_STATES, captureSpec } from '#src/features/capture/model/capture-states.ts';
import { performanceBudget } from '#src/features/capture/model/performance-budget.ts';
import { requireNoRebuild } from '#src/features/capture/model/site-rebuild.ts';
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
 * What `capture` is started with: the dev server's port, the folder the capture goes to, if not the default, and the
 * states `--state` names, if any.
 */
interface CaptureCommandOptions {
  readonly out: Option.Option<string>;
  readonly port: number;
  readonly state: readonly string[];
}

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
 * match the screenshot of the baseline within the tolerance `verify` holds them to, which it copies from the baseline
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
      [REFERENCE_FOLDER_VARIABLE]: path.join(root, BASELINE_FOLDER),
    },
  });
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
 * Replaces the baseline of the capture folder with the staged screenshots: the folder of each state captured, or, on a
 * capture of every state, the whole baseline folder, so a state no longer captured leaves no screenshots behind. Returns
 * the baseline folder.
 */
const promoteStaged = Effect.fnUntraced(function* (states: typeof CAPTURE_STATES, { folder, isWhole, staging }: PromoteStagedOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const baseline = path.join(folder, BASELINE_FOLDER);

  if (isWhole) {
    yield* fileSystem.remove(baseline, {
      force: true,
      recursive: true,
    });
  }

  yield* fileSystem.makeDirectory(baseline, {
    recursive: true,
  });

  yield* Effect.forEach(
    states,
    (selected) => {
      return replaceFolder(path.join(staging, selected.name), path.join(baseline, selected.name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return baseline;
});

/**
 * A new folder inside the capture folder (so that moving from it into the baseline stays on one file system) that the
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
 * Captures every state, or the ones `--state` names, into the capture folder: replaces their screenshots and writes the
 * performance budget the capture measured. The screenshots go to a staging folder inside the capture folder and into the
 * baseline only once the Site is known not to have been rebuilt meanwhile, so a failed capture leaves the baseline and
 * the budget as they were.
 */
const capture = Effect.fn('capture')(
  function* ({ out, port, state }: CaptureCommandOptions) {
    yield* requireFfmpegBuild;

    const states = yield* selectedStates(state);
    const folder = yield* captureFolder(out);
    const staging = yield* stagingFolder(folder);
    const isWhole = Array.isReadonlyArrayEmpty(state);

    const captured = yield* captureStates(states, {
      port,
      root: folder,
      staging,
    });

    yield* requireNoRebuild(captured);

    const baseline = yield* promoteStaged(states, {
      folder,
      isWhole,
      staging,
    });

    const budgetFolder = yield* writeBudget(folder, {
      isWhole,
      measured: performanceBudget(captured),
      states: Array.map(states, Struct.get('name')),
    });

    yield* Console.log(`Wrote the screenshots to ${baseline} and the performance budget to ${budgetFolder}.`);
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
    state: Flag.String('state').pipe(Flag.withDescription('Capture only this state, leaving the other baselines and budget entries alone; repeat the flag for several (default: every state)'), Flag.atLeast(0)),
  },
  capture,
).pipe(Command.withDescription('Capture screenshots of every page and state of the Site and its performance budget'), Command.provide(standInServerLayer));
