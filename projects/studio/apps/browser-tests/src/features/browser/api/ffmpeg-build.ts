import { Array, Config, Effect, FileSystem, Function, Option, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { browserLinks, ffmpegExecutableNames, ffmpegInstallLocation, ffmpegMissingMessage } from '#src/features/browser/model/ffmpeg-install.ts';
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
 * The folder a run's Playwright gets as its browsers folder, inside the package's gitignored `results/`.
 */
const SYNTHESIZED_BROWSERS = 'results/browsers';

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
 * The target of a link; none where there is no link.
 */
const linkTarget = Effect.fnUntraced(function* (link: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readLink(link).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
});

/**
 * Links `target` as `link` unless a working link is there already; a link that dangles or points elsewhere is replaced.
 */
const ensureLink = Effect.fnUntraced(function* (target: string, link: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const current = yield* linkTarget(link);
  const working = yield* fileSystem.exists(link);

  if (working && Option.contains(current, target)) {
    return;
  }

  yield* fileSystem.remove(link, {
    force: true,
    recursive: true,
  });

  yield* fileSystem.symlink(target, link).pipe(
    Effect.catchReason('PlatformError', 'AlreadyExists', () => {
      return Effect.void;
    }),
  );
});

/**
 * Synthesizes the browsers folder at `folder` from the real one at `real`, so the build `wanted` names is there.
 */
const synthesizeBrowsers = Effect.fnUntraced(function* (real: string, folder: string, wanted: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(real).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  yield* Effect.forEach(
    browserLinks(entries, wanted),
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
 * Fails at once, naming the folder and the fix, when no ffmpeg build the pinned Playwright records video with can be
 * found, and succeeds with the browsers folder to run Playwright with. Playwright finds its ffmpeg only as
 * `$PLAYWRIGHT_BROWSERS_PATH/ffmpeg-<revision>` for the revision it is pinned to, and a cloud image ships another one, so
 * the folder is synthesized in the package's `results/browsers`: a link to every entry of the real browsers folder, and
 * the newest shipped `ffmpeg-<revision>` under the wanted name where that one is missing. Every command that records
 * video runs it first; without a build every spec fails minutes into a run, before a page opens.
 */
export const requireFfmpegBuild = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { executables, location } = yield* installOf;
  const real = path.dirname(location);
  const folder = yield* synthesizedBrowsersPath;

  yield* synthesizeBrowsers(real, folder, path.basename(location));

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
