import { Effect, Stream } from 'effect';

import type { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * How many groups are polled at once.
 */
const POLL_CONCURRENCY = 4;

/**
 * Polls each group once, right away, through the first state of its progress stream, which checks its pending members
 * and saves the group's summary; a group whose poll fails is left to the next round, so one bad group never stops the
 * others.
 */
export const pollGroups = (studioRpcClient: (typeof StudioRpcClient)['Service'], groups: readonly GenerationRef[]) => {
  return Effect.forEach(
    groups,
    (group) => {
      return studioRpcClient.GroupProgress(group).pipe(Stream.take(1), Stream.runDrain, Effect.ignore);
    },
    {
      concurrency: POLL_CONCURRENCY,
      discard: true,
    },
  );
};
