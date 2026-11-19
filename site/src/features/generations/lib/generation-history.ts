import { Array, Effect } from 'effect';

import type { DraftAccess } from '@/features/drafts/lib/draft-access';
import { Generations } from '@/features/generations/model/generation-repository';

/**
 * Builds the operation that lists one draft's generation history, newest page first, one entry per group.
 */
export const historyOperation = (draftAccess: (typeof DraftAccess)['Service']) => {
  return Effect.fn('Generations.history')(function* (id: string, cursor?: string) {
    const composition = yield* draftAccess.composition(id);
    const generations = yield* Generations;
    const page = yield* generations.list(id, cursor);

    return {
      draft_id: id,
      generations: Array.map(page.items, (record) => {
        return record.summary();
      }),
      next_cursor: page.next_cursor,
      parent: composition.parent,
    };
  });
};
