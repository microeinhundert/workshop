import { DateTime, Effect } from 'effect';

import type { RecordServices } from '#src/features/generations/lib/group-records.ts';
import { Favorites } from '#src/features/generations/model/favorite-repository.ts';
import { requireMarkedFavorite, requireUnmarkedFavorite } from '#src/features/generations/model/favorite.ts';
import { GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { LibraryStart } from '#src/shared/model/library-query.ts';

/**
 * Lists the favorites across all drafts for the library's favorites filter from where the page starts, newest favorite
 * first, group members included.
 */
const listFavorites = Effect.fn('Generations.listFavorites')(function* (start: LibraryStart) {
  const favorites = yield* Favorites;
  const page = yield* favorites.list(start);

  return {
    generations: page.items,
    nextCursor: page.nextCursor,
    previousCursor: page.previousCursor,
  };
});

/**
 * Builds the operation that marks a live individual generation, group members included, a favorite after confirming
 * its draft is accessible; a favorite keeps its first favorite time.
 */
const favoriteOperation = (services: RecordServices) => {
  return Effect.fn('Generations.favorite')(function* (ref: GenerationRef) {
    yield* services.draftAccess.confirm(ref.draftId);
    const favorites = yield* Favorites;
    const now = yield* DateTime.now;
    const marked = yield* favorites.favorite(ref, now);

    const favoritedAt = yield* domain(() => {
      return requireMarkedFavorite(marked);
    });

    yield* services.events.publish(
      GenerationEventSchema.cases.GenerationFavorited.make({
        ref,
      }),
    );

    return {
      ...ref,
      favoritedAt,
    };
  });
};

/**
 * Builds the operation that unmarks a favorite after confirming its draft is accessible.
 */
const unfavoriteOperation = (services: RecordServices) => {
  return Effect.fn('Generations.unfavorite')(function* (ref: GenerationRef) {
    yield* services.draftAccess.confirm(ref.draftId);
    const favorites = yield* Favorites;
    const unmarked = yield* favorites.unfavorite(ref);

    yield* domain(() => {
      return requireUnmarkedFavorite(unmarked);
    });

    yield* services.events.publish(
      GenerationEventSchema.cases.GenerationUnfavorited.make({
        ref,
      }),
    );

    return ref;
  });
};

/**
 * Builds the favorite operations: marking and unmarking a favorite, and listing the favorites.
 */
export const favoriteOperations = (services: RecordServices) => {
  return {
    favorite: favoriteOperation(services),
    listFavorites,
    unfavorite: unfavoriteOperation(services),
  };
};
