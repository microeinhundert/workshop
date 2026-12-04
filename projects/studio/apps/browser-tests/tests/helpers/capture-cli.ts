import { Command } from 'effect/cli';

import { captureCommand } from '#src/app/cli/capture-command.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';

/**
 * The `capture` command line, run on the given arguments with the ffmpeg build `ffmpeg` says.
 */
export const capture = (args: readonly string[], ffmpeg: PlaywrightBehaviour = 'installed') => {
  return withPlaywright(
    ffmpeg,
    Command.runWith(captureCommand, {
      version: '0.0.0',
    })(args),
  );
};
