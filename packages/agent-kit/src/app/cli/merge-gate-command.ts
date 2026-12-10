import { repositorySlugText } from '@microeinhundert/git';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { pullFlag, repositoryFlag } from '#src/app/cli/flags.ts';
import { answerWith } from '#src/app/cli/verdict-command.ts';
import { mergeGateOf } from '#src/features/merge-gate/api/merge-gate.ts';

/**
 * `merge-gate`: passes a pull request the agent may merge, one that is open, not a draft, and whose every check run on
 * the head commit succeeded.
 */
export const mergeGateCommand = Command.make(
  'merge-gate',
  {
    pull: pullFlag,
    repository: repositoryFlag,
  },
  Effect.fnUntraced(function* (flags) {
    const reasons = yield* mergeGateOf(repositorySlugText(flags.repository), flags.pull);

    yield* answerWith('merge-gate', reasons);
  }),
).pipe(Command.withDescription('Answer whether the agent may merge a pull request; exit 1 refuses, 2 means GitHub could not be read'));
