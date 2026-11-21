import { Array, Effect } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';

/**
 * Builds the operation that lists one draft's generation history, newest page first, one entry per group.
 */
export const historyOperation = (draftAccess: (typeof DraftAccess)['Service']) => {
  return Effect.fn('Generations.history')(function* (id: string, cursor?: string) {
    const composition = yield* draftAccess.composition(id);
    const generations = yield* Generations;
    const page = yield* generations.list(id, cursor);

    return {
      draftId: id,
      generations: Array.map(page.items, (record) => {
        return record.summary();
      }),
      nextCursor: page.nextCursor,
      parent: composition.parent,
    };
  });
};
