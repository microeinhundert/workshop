import { Effect, FileSystem, Predicate } from 'effect';
import { ChildProcess } from 'effect/process';

import { ffmpegInstallLocation, ffmpegMissingMessage } from '#src/features/browser/model/ffmpeg-install.ts';
import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';
import { ToolFailed } from '#src/shared/model/tool-failed.ts';

/**
 * Playwright's executable, which npm puts on the `PATH` of every script from the workspace's `node_modules/.bin`.
 */
const PLAYWRIGHT = 'playwright';

/**
 * Asks the pinned Playwright, without installing anything, where it keeps the ffmpeg build it records video with.
 */
const installLocation = Effect.gen(function* () {
  const run = yield* runTool(
    'playwright install --dry-run ffmpeg',
    ChildProcess.make(PLAYWRIGHT, ['install', '--dry-run', 'ffmpeg'], {
      forceKillAfter: TOOL_SHUTDOWN_GRACE,
    }),
  );

  const { stdout } = yield* requireSuccess(run);

  return yield* Effect.fromOption(ffmpegInstallLocation(stdout)).pipe(
    Effect.mapError(() => {
      return ToolFailed.make({
        message: 'playwright install --dry-run ffmpeg named no install location.',
        output: stdout,
      });
    }),
  );
});

/**
 * Fails at once, naming the folder and the fix, when the ffmpeg build the pinned Playwright records video with is not
 * installed; without it every spec fails minutes into a run, before a page opens.
 */
export const requireFfmpegBuild = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const location = yield* installLocation;

  yield* Effect.filterOrFail(fileSystem.exists(location), Predicate.isTruthy, () => {
    return ToolFailed.make({
      message: ffmpegMissingMessage(location),
      output: '',
    });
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
