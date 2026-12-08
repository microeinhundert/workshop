import type { ProcessSignalled } from '@microeinhundert/effect-kit';
import { Cause, Duration, Predicate } from 'effect';
import type { PlatformError } from 'effect/PlatformError';

import { GitCommandFailed } from '#src/shared/model/git-failures.ts';

/**
 * The failure of a git command that did not run to its end: one that had not ended after its timeout, or that a signal
 * ended (the runner out of memory, a cancelled job), needs a rerun; one that could not start needs git on the runner.
 */
export const unfinishedGit = (command: string, timeout: Duration.Duration) => {
  return (error: Cause.TimeoutError | PlatformError | ProcessSignalled) => {
    if (Cause.isTimeoutError(error)) {
      return GitCommandFailed.make({
        fix: 'Rerun the job; should the command keep hanging, run it by hand to see what it waits for.',
        message: `\`${command}\` had not ended after ${Duration.toSeconds(timeout)} seconds, so release-kit stopped it.`,
      });
    }

    if (Predicate.isTagged(error, 'ProcessSignalled')) {
      return GitCommandFailed.make({
        fix: 'Rerun the job; should the runner keep ending it, give the job more memory.',
        message: `\`${command}\` was ended by ${error.signal}.`,
      });
    }

    return GitCommandFailed.make({
      fix: 'Install git on the runner, then rerun the job.',
      message: `\`${command}\` could not run: ${error.message}.`,
    });
  };
};
