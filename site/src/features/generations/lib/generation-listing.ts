import { Array, Effect } from 'effect';

import { requireGalleryCursor } from '@/features/generations/lib/gallery-cursor';
import { Generations } from '@/features/generations/model/generation-repository';
import { domain } from '@/shared/lib/domain-effect';

/**
 * Lists generations across all drafts for the gallery, one entry per group.
 */
export const list = Effect.fn('Generations.list')(function* (cursor?: string) {
  yield* domain(() => {
    return requireGalleryCursor(cursor);
  });
  const generations = yield* Generations;
  const page = yield* generations.listAll(cursor);

  return {
    generations: Array.map(page.items, (record) => {
      return record.gallerySummary();
    }),
    next_cursor: page.cursor,
  };
});
