import { Effect } from 'effect';

import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { ListingStart } from '#src/features/generations/model/listing-start.ts';

/**
 * Lists generations across all drafts for the generation listing from where the page starts, newest first, one card per group.
 */
const list = Effect.fn('Generations.list')(function* (start: ListingStart) {
  const generations = yield* Generations;
  const page = yield* generations.listAll(start);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
  };
});

/**
 * Lists every live individual generation across all drafts from where the page starts, newest first, group members
 * included and group records left out, each with its favorite state.
 */
const listImages = Effect.fn('Generations.listImages')(function* (start: ListingStart) {
  const generations = yield* Generations;
  const page = yield* generations.listImages(start);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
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
  };
});

/**
 * The listing operations: the generation listing's cards, one per group, every image and every group, each newest first from where a page starts.
 */
export const listingOperations = {
  list,
  listGroups,
  listImages,
};
