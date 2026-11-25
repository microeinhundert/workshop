import { Effect } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { HistoryStartSchema } from '#src/features/generations/model/listing-views.ts';

/**
 * Builds the operation that lists one draft's generation history from where the page starts, newest first, one entry per
 * group, reading the draft and its page at once.
 */
export const historyOperation = (draftAccess: (typeof DraftAccess)['Service']) => {
  return Effect.fn('Generations.history')(function* (start: typeof HistoryStartSchema.Type) {
    const generations = yield* Generations;

    const [composition, page] = yield* Effect.all([draftAccess.composition(start.draftId), generations.list(start.draftId, start)], {
      concurrency: 'unbounded',
    });

    return {
      draftId: start.draftId,
      generations: page.items,
      nextCursor: page.nextCursor,
      parent: composition.parent,
    };
  });
};
