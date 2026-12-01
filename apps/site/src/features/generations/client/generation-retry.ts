import type { Command } from '@effect/ui';

import { SAVED_GENERATION_TAGS } from '#src/shared/client/rpc/query-tags.ts';

/**
 * The runs of one retry queue, so a press during a run waits for it.
 */
const QUEUE: Command.Mode = 'queue';

/**
 * The options of the command with which a page loads its generation queries again, for the "Try again" of a failed
 * page. Each issuer declares its own silent `Command.Service` from them: it does nothing itself, and its run marks the
 * entries of `SAVED_GENERATION_TAGS` stale, which refetches each watched one, the failed one included.
 */
export const RETRY_GENERATIONS = {
  invalidates: () => {
    return SAVED_GENERATION_TAGS;
  },
  mode: QUEUE,
};
