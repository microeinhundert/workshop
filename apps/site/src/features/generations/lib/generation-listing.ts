import { Effect } from 'effect';

import type { GalleryPosition } from '#src/features/generations/model/gallery-views.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';

/**
 * Lists generations across all drafts for the gallery from the given position, newest first, one card per group.
 */
export const list = Effect.fn('Generations.list')(function* (position: GalleryPosition) {
  const generations = yield* Generations;
  const page = yield* generations.listAll(position);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
  };
});
