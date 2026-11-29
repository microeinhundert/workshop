import { Effect, FileSystem } from 'effect';
import { ChildProcess } from 'effect/process';

import { ffmpegInstallLocation, ffmpegMissingMessage } from '#src/features/browser/model/ffmpeg-install.ts';
import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';
import { PLAYWRIGHT } from '#src/shared/model/playwright-command.ts';
import { ToolFailed } from '#src/shared/model/tool-failed.ts';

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

  return yield* Effect.fromOption(ffmpegInstallLocation(stdout), () => {
    return ToolFailed.make({
      message: 'playwright install --dry-run ffmpeg named no install location.',
      output: stdout,
    });
  });
});

/**
 * Fails at once, naming the folder and the fix, when the ffmpeg build the pinned Playwright records video with is not
 * installed, and succeeds with that folder; without it every spec fails minutes into a run, before a page opens.
 */
export const requireFfmpegBuild = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const location = yield* installLocation;

  const installed = yield* fileSystem.exists(location);

  if (installed) {
    return location;
  }

  return yield* ToolFailed.make({
    message: ffmpegMissingMessage(location),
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
