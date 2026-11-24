import { Effect } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { HistoryPositionSchema } from '#src/features/generations/model/listing-views.ts';

/**
 * Builds the operation that lists one draft's generation history from the given position, newest first, one entry per
 * group, reading the draft and its page at once.
 */
export const historyOperation = (draftAccess: (typeof DraftAccess)['Service']) => {
  return Effect.fn('Generations.history')(function* (position: typeof HistoryPositionSchema.Type) {
    const generations = yield* Generations;

    const [composition, page] = yield* Effect.all([draftAccess.composition(position.draftId), generations.list(position.draftId, position)], {
      concurrency: 'unbounded',
    });

    return {
      draftId: position.draftId,
      generations: page.items,
      nextCursor: page.nextCursor,
      parent: composition.parent,
    };
  });
};
