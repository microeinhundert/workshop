import { repositorySlugText } from '@microeinhundert/git';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { pullFlag, repositoryFlag } from '#src/app/cli/flags.ts';
import { answerWith } from '#src/app/cli/verdict-command.ts';
import { ownerApprovalOf } from '#src/features/owner-approval/api/owner-approval.ts';

/**
 * `owner-approval`: passes a pull request that changes no protected path, or that the owner approved with the label
 * `owner-approved` in the GitHub UI.
 */
export const ownerApprovalCommand = Command.make(
  'owner-approval',
  {
    pull: pullFlag,
    repository: repositoryFlag,
  },
  Effect.fnUntraced(function* (flags) {
    const reasons = yield* ownerApprovalOf(repositorySlugText(flags.repository), flags.pull);

    yield* answerWith('owner-approval', reasons);
  }),
).pipe(Command.withDescription('Pass a pull request that changes no protected path or that the owner approved; exit 1 refuses, 2 means GitHub could not be read'));
