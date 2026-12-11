import { repositorySlugText } from '@microeinhundert/git';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { answerWithText } from '#src/app/cli/answer-text.ts';
import { repositoryFlag } from '#src/app/cli/flags.ts';
import { openQueue } from '#src/features/queue/api/open-queue.ts';
import { encodeQueue } from '#src/features/queue/model/queue-records.ts';

/**
 * `queue`: prints the open issues as the lists an agent works through, as one JSON object, or the issues that pause the
 * agents.
 */
export const queueCommand = Command.make(
  'queue',
  {
    repository: repositoryFlag,
  },
  Effect.fnUntraced(function* (flags) {
    const queue = yield* openQueue(repositorySlugText(flags.repository));

    const text = yield* encodeQueue(queue);

    yield* answerWithText(text);
  }),
).pipe(Command.withDescription('Print the open issues as the lists an agent works through, as JSON; exit 2 means GitHub could not be read'));
