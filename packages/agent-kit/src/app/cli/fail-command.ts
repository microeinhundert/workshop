import { repositorySlugText } from '@microeinhundert/git';
import { Effect, Result, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { answerWithText } from '#src/app/cli/answer-text.ts';
import { issueFlag, runFlag } from '#src/app/cli/claim-flags.ts';
import { repositoryFlag } from '#src/app/cli/flags.ts';
import { answerWith } from '#src/app/cli/verdict-command.ts';
import { failTask } from '#src/features/claim/api/fail-task.ts';

/**
 * `fail`: records a failed attempt of the run that holds an issue; the second failure parks the issue for the owner.
 */
export const failCommand = Command.make(
  'fail',
  {
    issue: issueFlag,
    repository: repositoryFlag,
    run: runFlag,
    tried: Flag.String('tried').pipe(Flag.withSchema(Schema.NonEmptyString), Flag.withDescription('What the run tried, for the next run')),
  },
  Effect.fnUntraced(function* (flags) {
    const outcome = yield* failTask(
      {
        issue: flags.issue,
        repository: repositorySlugText(flags.repository),
      },
      flags.run,
      flags.tried,
    );

    yield* Result.match(outcome, {
      onFailure: (reason) => {
        return answerWith('fail', [reason]);
      },
      onSuccess: (recorded) => {
        return answerWithText(`fail: ${recorded}`);
      },
    });
  }),
).pipe(Command.withDescription('Record a failed attempt of the run that holds an issue, and park the issue on the second; exit 1 refuses, 2 means GitHub could not be read'));
