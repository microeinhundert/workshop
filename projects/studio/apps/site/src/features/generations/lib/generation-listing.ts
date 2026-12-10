import { Effect } from 'effect';

import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { LibraryStart } from '#src/shared/model/library-query.ts';
import type { ListingStart } from '#src/shared/model/listing-start.ts';

/**
 * Lists generations across all drafts for the generation listing from where the page starts, newest first, one card per
 * group.
 */
const list = Effect.fn('Generations.list')(function* (start: ListingStart) {
  const generations = yield* Generations;
  const page = yield* generations.listAll(start);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
    previousCursor: page.previousCursor,
  };
});

/**
 * Lists every live individual generation across all drafts from where the page starts, newest first, group members
 * included and group records left out, each with its favorite state, narrowed to the prompts that hold the searched
 * words.
 */
const listImages = Effect.fn('Generations.listImages')(function* (start: LibraryStart) {
  const generations = yield* Generations;
  const page = yield* generations.listImages(start);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
    previousCursor: page.previousCursor,
  };
});

/**
 * Lists the groups across all drafts from where the page starts, newest first, each with the projection of its members.
 */
const listGroups = Effect.fn('Generations.listGroups')(function* (start: ListingStart) {
  const generations = yield* Generations;
  const page = yield* generations.listGroups(start);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
    previousCursor: page.previousCursor,
  };
});

/**
 * The listing operations: the generation listing's cards, one per group, every image and every group, each newest first
 * from where a page starts.
 */
export const listingOperations = {
  list,
  listGroups,
  listImages,
};
