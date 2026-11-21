import { Array, Effect } from 'effect';

import { Generations } from '#src/features/generations/model/generation-repository.ts';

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
    nextCursor: page.nextCursor,
  };
});
