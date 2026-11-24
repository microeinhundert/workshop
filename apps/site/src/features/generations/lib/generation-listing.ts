import { Effect } from 'effect';

import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { PagePosition } from '#src/features/generations/model/listing-views.ts';

/**
 * Lists generations across all drafts for the listing from the given position, newest first, one card per group.
 */
const list = Effect.fn('Generations.list')(function* (position: PagePosition) {
  const generations = yield* Generations;
  const page = yield* generations.listAll(position);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
  };
});

/**
 * Lists every live individual generation across all drafts from the given position, newest first, group members
 * included and group records left out, each with its favorite state.
 */
const listImages = Effect.fn('Generations.listImages')(function* (position: PagePosition) {
  const generations = yield* Generations;
  const page = yield* generations.listImages(position);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
  };
});

/**
 * Lists the groups across all drafts from the given position, newest first, each with the projection of its members.
 */
const listGroups = Effect.fn('Generations.listGroups')(function* (position: PagePosition) {
  const generations = yield* Generations;
  const page = yield* generations.listGroups(position);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
  };
});

/**
 * The listing operations: the listing's cards, every image and every group, each newest first from a position.
 */
export const listingOperations = {
  list,
  listGroups,
  listImages,
};
