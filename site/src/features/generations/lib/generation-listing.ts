import { Array, Effect } from 'effect';

import { Generations } from '@/features/generations/model/generation-repository';

/**
 * Lists generations across all drafts for the gallery, one entry per group.
 */
export const list = Effect.fn('Generations.list')(function* (cursor?: string) {
  const generations = yield* Generations;
  const page = yield* generations.listAll(cursor);

  return {
    generations: Array.map(page.items, (record) => {
      return record.summary();
    }),
    next_cursor: page.next_cursor,
  };
});
