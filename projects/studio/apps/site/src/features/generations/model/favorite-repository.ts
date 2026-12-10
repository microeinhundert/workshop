import { Context, type DateTime, type Option } from 'effect';

import type { ListedCard } from '#src/features/generations/model/listed-generations.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { LibraryStart } from '#src/shared/model/library-query.ts';
import type { Operation, Page } from '#src/shared/model/operation.ts';

/**
 * Port that keeps the signed-in user's favorites: marks and unmarks live individual generations and lists the favorites
 * page by page from where a page starts, newest favorite first, only those whose prompt holds the words of the start's
 * search, if it has one. A favorite reads as the record's `favoritedAt`; marking one answers its favorite time, keeping
 * the first one, and unmarking whether the generation is live; both answer none or `false` for a deleted, unknown or
 * group record. A deletion tombstone clears the favorite.
 */
export interface FavoriteRepository {
  readonly favorite: (ref: GenerationRef, now: DateTime.Utc) => Operation<Option.Option<DateTime.Utc>>;
  readonly list: (start: LibraryStart) => Operation<Page<ListedCard>>;
  readonly unfavorite: (ref: GenerationRef) => Operation<boolean>;
}

/**
 * The signed-in user's favorites. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Favorites extends Context.Service<Favorites, FavoriteRepository>()('@microeinhundert/studio-site/features/generations/model/favorite-repository/Favorites') {}
