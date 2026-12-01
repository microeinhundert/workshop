import { Effect, FileSystem, Option, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { ffmpegExecutableNames, ffmpegInstallLocation, ffmpegMissingMessage } from '#src/features/browser/model/ffmpeg-install.ts';
import { checkSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';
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
 * Fails at once, naming the folder and the fix, when the ffmpeg build the pinned Playwright records video with is not
 * installed, that is, when its folder holds no ffmpeg executable, and succeeds with that folder. Every command that
 * records video runs it first; without the build every spec fails minutes into a run, before a page opens.
 */
export const requireFfmpegBuild = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { executables, location } = yield* installOf;

  const present = yield* Effect.findFirst(executables, (executable) => {
    return fileSystem.exists(path.join(location, executable));
  });

  if (Option.isSome(present)) {
    return location;
  }

  return yield* ToolFailed.make({
    message: ffmpegMissingMessage(location, executables),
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
