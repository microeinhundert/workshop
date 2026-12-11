import { repositorySlugText } from '@microeinhundert/git';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { answerWithText } from '#src/app/cli/answer-text.ts';
import { issueFlag, runFlag } from '#src/app/cli/claim-flags.ts';
import { repositoryFlag } from '#src/app/cli/flags.ts';
import { releaseClaim } from '#src/features/claim/api/release-claim.ts';

/**
 * `release`: deletes every claim of a run on an issue, none being no failure.
 */
export const releaseCommand = Command.make(
  'release',
  {
    issue: issueFlag,
    repository: repositoryFlag,
    run: runFlag,
  },
  Effect.fnUntraced(function* (flags) {
    const released = yield* releaseClaim(
      {
        issue: flags.issue,
        repository: repositorySlugText(flags.repository),
      },
      flags.run,
    );

    yield* answerWithText(`release: ${released} claims of run ${flags.run} on issue #${flags.issue} deleted`);
  }),
).pipe(Command.withDescription('Delete the claims of a run on an issue; exit 2 means GitHub could not be read'));
