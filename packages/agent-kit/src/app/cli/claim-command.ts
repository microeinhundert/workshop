import { repositorySlugText } from '@microeinhundert/git';
import { DateTime, Effect, Result } from 'effect';
import { Command } from 'effect/cli';

import { answerWithText } from '#src/app/cli/answer-text.ts';
import { issueFlag, runFlag, ttlMinutesFlag } from '#src/app/cli/claim-flags.ts';
import { repositoryFlag } from '#src/app/cli/flags.ts';
import { answerWith } from '#src/app/cli/verdict-command.ts';
import { claimTask } from '#src/features/claim/api/claim-task.ts';

/**
 * `claim`: claims an issue for a run, or renews the run's claim. Exit code 0 prints the run and until when it holds the
 * issue, 1 names the reason it does not (a label that keeps the agents off the issue, a closed issue, a parked task, or
 * the run that holds it).
 */
export const claimCommand = Command.make(
  'claim',
  {
    issue: issueFlag,
    repository: repositoryFlag,
    run: runFlag,
    ttlMinutes: ttlMinutesFlag,
  },
  Effect.fnUntraced(function* (flags) {
    const outcome = yield* claimTask({
      issue: flags.issue,
      repository: repositorySlugText(flags.repository),
      run: flags.run,
      ttlMinutes: flags.ttlMinutes,
    });

    yield* Result.match(outcome, {
      onFailure: (reason) => {
        return answerWith('claim', [reason]);
      },
      onSuccess: ({ run, until }) => {
        return answerWithText(`claim: run ${run} holds issue #${flags.issue} until ${DateTime.formatIso(until)}`);
      },
    });
  }),
).pipe(Command.withDescription('Claim an issue for a run, or renew its claim; exit 1 says who holds it, 2 means GitHub could not be read'));
