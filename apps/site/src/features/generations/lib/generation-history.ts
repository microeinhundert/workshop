import { Effect } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';

/**
 * Builds the operation that lists one draft's generation history, newest first, one entry per group, reading the
 * draft and its page at once.
 */
export const historyOperation = (draftAccess: (typeof DraftAccess)['Service']) => {
  return Effect.fn('Generations.history')(function* (id: string, cursor?: string) {
    const generations = yield* Generations;

    const [composition, page] = yield* Effect.all([draftAccess.composition(id), generations.list(id, cursor)], {
      concurrency: 'unbounded',
    });

    return {
      draftId: id,
      generations: page.items,
      nextCursor: page.nextCursor,
      parent: composition.parent,
    };
  });
};
