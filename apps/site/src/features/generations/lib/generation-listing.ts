import { Effect } from 'effect';

import { Generations } from '#src/features/generations/model/generation-repository.ts';

/**
 * Lists generations across all drafts for the gallery, newest first, one card per group.
 */
export const list = Effect.fn('Generations.list')(function* (cursor?: string) {
  const generations = yield* Generations;
  const page = yield* generations.listAll(cursor);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
  };
});
