import { Effect, Stream } from 'effect';

import { MAX_POLL_WAIT } from '#src/features/generations/model/polling-policy.ts';
import { ignoreCauseLogged } from '#src/shared/lib/logged-failures.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * How many groups are polled at once.
 */
const POLL_CONCURRENCY = 4;

/**
 * What polling reads of the Studio RPC client: the progress stream of a group.
 */
interface GroupProgressSource {
  readonly GroupProgress: (group: GenerationRef) => Stream.Stream<unknown, unknown>;
}

/**
 * Polls each group once, right away, through the first state of its progress stream, which checks its pending members
 * and saves the group's summary; a group whose poll fails, dies or takes longer than a status call may wait is logged
 * as `group_poll_failed` and left to the next round, so one bad group never stops the others.
 */
export const pollGroups = (source: GroupProgressSource, groups: readonly GenerationRef[]) => {
  return Effect.forEach(
    groups,
    (group) => {
      return source.GroupProgress(group).pipe(Stream.take(1), Stream.runDrain, Effect.timeout(MAX_POLL_WAIT), ignoreCauseLogged(Effect.logWarning('group_poll_failed')));
    },
    {
      concurrency: POLL_CONCURRENCY,
      discard: true,
    },
  );
};
