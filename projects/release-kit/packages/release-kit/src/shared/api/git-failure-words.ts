import type { GitFailed, GitRefused } from '@microeinhundert/git';
import { Array, Duration, Match, String } from 'effect';

import { unfinishedWords } from '#src/shared/api/unfinished-process.ts';
import { GitCommandFailed } from '#src/shared/model/git-failures.ts';

/**
 * A message with its fix.
 */
interface Words {
  readonly fix: string;
  readonly message: string;
}

/**
 * The words of a git command that ended with an exit code that was no answer: the command, where it ran, the exit code
 * and what git wrote to standard error, with the fix given.
 */
export const refusedWords = (fix: string) => {
  return (reason: GitRefused, failure: GitFailed): Words => {
    return {
      fix,
      message: `\`git ${Array.join(failure.args, ' ')}\` failed in ${failure.folder} with ${reason.exitCode}: ${String.trim(reason.stderr)}.`,
    };
  };
};

/**
 * The failure of a shared git read as release-kit words it: a command that did not run to its end as `unfinishedWords`
 * says (a deadline of the given length, in seconds), one that ended with an exit code that was no answer as the given
 * words.
 */
export const gitCommandFailed = (deadline: Duration.Duration, refused: (reason: GitRefused, failure: GitFailed) => Words) => {
  return (failure: GitFailed) => {
    return Match.value(failure.reason).pipe(
      Match.tag('GitRefused', (reason) => {
        return GitCommandFailed.make(refused(reason, failure));
      }),
      Match.tag('ProcessLost', 'ProcessNotStarted', 'ProcessSignalled', 'ProcessTimedOut', (reason) => {
        return GitCommandFailed.make(
          unfinishedWords({
            line: `git ${Array.join(failure.args, ' ')}`,
            tool: 'git',
            within: `${Duration.toSeconds(deadline)} seconds`,
          })({
            reason,
          }),
        );
      }),
      Match.exhaustive,
    );
  };
};
