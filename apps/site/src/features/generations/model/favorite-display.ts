import { Predicate } from 'effect';

import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';

/**
 * Whether the generation a view shows is a favorite.
 */
export const isFavorite = (view: Pick<typeof FavoriteStateSchema.Type, 'favoritedAt'>) => {
  return Predicate.isNotUndefined(view.favoritedAt);
};

/**
 * The accessible name of a star toggle, the same in both states: `aria-pressed` tells whether it is on.
 */
export const FAVORITE_LABEL = 'Favorite';
