import { Array, Config, Effect, FileSystem, Function, Option, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { browserLinks, ffmpegExecutableNames, ffmpegInstallLocation, ffmpegMissingMessage, isFfmpegFolder } from '#src/features/browser/model/ffmpeg-install.ts';
import { BROWSERS_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { checkSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';
import { packagePath } from '#src/shared/lib/package-paths.ts';
import { PLAYWRIGHT } from '#src/shared/model/playwright-command.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Where the ffmpeg build belongs and what its executable may be called, as the pinned Playwright says.
 */
interface FfmpegInstall {
  readonly executables: readonly string[];
  readonly location: string;
}

/**
 * The failure of a dry run whose output names nothing of the kind, carrying that output.
 */
const nothingNamed = (what: string, output: string) => {
  return () => {
    return ToolFailed.make({
      message: `playwright install --dry-run ffmpeg named no ${what}.`,
      output,
    });
  };
};

/**
 * Asks the pinned Playwright, without installing anything, where it keeps the ffmpeg build it records video with and
 * which executable the build holds.
 */
const installOf = Effect.gen(function* () {
  const run = yield* runTool(
    'playwright install --dry-run ffmpeg',
    ChildProcess.make(PLAYWRIGHT, ['install', '--dry-run', 'ffmpeg'], {
      forceKillAfter: TOOL_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  const { stdout } = yield* checkSuccess(run);
  const location = yield* Effect.fromOption(ffmpegInstallLocation(stdout), nothingNamed('install location', stdout));
  const executables = yield* Effect.fromOption(ffmpegExecutableNames(stdout), nothingNamed('download', stdout));

  const install: FfmpegInstall = {
    executables,
    location,
  };

  return install;
});

/**
 * The folder a run's Playwright gets as its browsers folder, in the package's `node_modules/.cache`: gitignored with
 * `node_modules`, and outside every results folder, which `run` refuses or empties (`prepareResultsFolder`) and CI
 * uploads.
 */
const SYNTHESIZED_BROWSERS = 'node_modules/.cache/browser-tests/browsers';

/**
 * The absolute path of the synthesized browsers folder, built by `requireFfmpegBuild`: the one
 * `BROWSER_TESTS_BROWSERS_FOLDER` names, or else the package's own.
 */
export const synthesizedBrowsersPath = Effect.gen(function* () {
  const named = yield* Config.String(BROWSERS_FOLDER_VARIABLE).pipe(Config.option, Effect.orDie);

  return yield* Option.match(named, {
    onNone: () => {
      return packagePath(SYNTHESIZED_BROWSERS);
    },
    onSome: Effect.succeed,
  });
});

/**
 * The target of a link; none where there is no link, and where the entry is no link (a file or a folder).
 */
const linkTarget = Effect.fnUntraced(function* (link: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readLink(link).pipe(
    Effect.asSome,
    Effect.catchReasons('PlatformError', {
      NotFound: Function.constant(Effect.succeedNone),
      Unknown: Function.constant(Effect.succeedNone),
    }),
  );
});

/**
 * Replaces the entry at `link` by a link to `target` in one step: the link is made under a temporary name in the same
 * folder and renamed over the entry, so a Playwright of a concurrent run never finds the entry missing.
 */
const replaceLink = Effect.fnUntraced(function* (target: string, link: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    directory: path.dirname(link),
    prefix: '.link-',
  });

  const staged = path.join(scratch, path.basename(link));

  yield* fileSystem.symlink(target, staged);
  yield* fileSystem.rename(staged, link);
}, Effect.scoped);

/**
 * Links `target` as `link` unless a working link is there already. A link that dangles or points elsewhere is replaced
 * ({@link replaceLink}); an entry that is no link (a file or a folder) is removed first.
 */
const ensureLink = Effect.fnUntraced(function* (target: string, link: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const current = yield* linkTarget(link);
  const working = yield* fileSystem.exists(link);

  if (working && Option.contains(current, target)) {
    return;
  }

  if (Option.isNone(current)) {
    yield* fileSystem.remove(link, {
      force: true,
      recursive: true,
    });
  }

  yield* replaceLink(target, link);
});

/**
 * The ffmpeg build folders among the `entries` of the real browsers folder that hold one of the `executables`.
 */
const usableBuilds = Effect.fnUntraced(function* (real: string, entries: readonly string[], executables: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.filter(
    Array.filter(entries, isFfmpegFolder),
    (entry) => {
      return Effect.map(
        Effect.findFirst(executables, (executable) => {
          return fileSystem.exists(path.join(real, entry, executable));
        }),
        Option.isSome,
      );
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Where the synthesized browsers folder is built from and into, the name of the ffmpeg build the pinned Playwright wants
 * and the executables a build may hold.
 */
interface SynthesisOptions {
  readonly executables: readonly string[];
  readonly folder: string;
  readonly real: string;
  readonly wanted: string;
}

/**
 * Synthesizes the browsers folder from the real one, so the build wanted is there.
 */
const synthesizeBrowsers = Effect.fnUntraced(function* ({ executables, folder, real, wanted }: SynthesisOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(real).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  const usable = yield* usableBuilds(real, entries, executables);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  yield* Effect.forEach(
    browserLinks(entries, wanted, usable),
    ({ name, target }) => {
      return ensureLink(path.join(real, target), path.join(folder, name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The synthesized folder; fails when it is the real browsers folder (`PLAYWRIGHT_BROWSERS_PATH` exported to it), since
 * linking its entries would replace every one by a link to itself.
 */
const distinctFolder = Effect.fnUntraced(function* (real: string, folder: string) {
  const path = yield* Path.Path;

  if (path.resolve(real) === path.resolve(folder)) {
    return yield* ToolFailed.make({
      message: `The synthesized browsers folder ${folder} is the real browsers folder itself, so linking its entries would replace every one by a link to itself. Point PLAYWRIGHT_BROWSERS_PATH at the real browsers folder, or ${BROWSERS_FOLDER_VARIABLE} at another one.`,
      output: '',
    });
  }

  return folder;
});

/**
 * Synthesizes the browsers folder; a failure of the file system names the folder.
 */
const buildFolder = (options: SynthesisOptions) => {
  return synthesizeBrowsers(options).pipe(
    Effect.catchTag('PlatformError', (cause) => {
      return Effect.fail(
        ToolFailed.make({
          message: `Could not build the browsers folder ${options.folder}: ${cause.message}`,
          output: '',
        }),
      );
    }),
  );
};

/**
 * Fails at once, naming the folder and the fix, when no ffmpeg build the pinned Playwright records video with can be
 * found, and succeeds with the browsers folder to run Playwright with. Playwright finds its ffmpeg only as
 * `$PLAYWRIGHT_BROWSERS_PATH/ffmpeg-<revision>` for the revision it is pinned to, and a cloud image ships another one, so
 * the folder is synthesized in the package's `node_modules/.cache/browser-tests/browsers`: a link to every entry of the
 * real browsers folder, and the newest shipped `ffmpeg-<revision>` that holds an executable under the wanted name where
 * that one is missing or holds none. Every command that records video runs it first (`BrowsersFolder`); without a build
 * every spec fails minutes into a run, before a page opens.
 */
export const requireFfmpegBuild = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { executables, location } = yield* installOf;
  const real = path.dirname(location);

  const folder = yield* Effect.flatMap(synthesizedBrowsersPath, (synthesized) => {
    return distinctFolder(real, synthesized);
  });

  yield* buildFolder({
    executables,
    folder,
    real,
    wanted: path.basename(location),
  });

  const present = yield* Effect.findFirst(executables, (executable) => {
    return fileSystem.exists(path.join(folder, path.basename(location), executable));
  });

  if (Option.isSome(present)) {
    return folder;
  }

  return yield* ToolFailed.make({
    message: ffmpegMissingMessage(location, executables, real),
    output: '',
  });
}).pipe(
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(
      ToolFailed.make({
        message: `Could not look for the ffmpeg build: ${cause.message}`,
        output: '',
      }),
    );
  }),
);
