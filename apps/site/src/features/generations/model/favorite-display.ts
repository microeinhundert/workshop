import { Function, Option, Predicate } from 'effect';

import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';

/**
 * Whether the generation a view shows is a favorite.
 */
export const isFavorite = (view: Pick<typeof FavoriteStateSchema.Type, 'favoritedAt'>) => {
  return Predicate.isNotUndefined(view.favoritedAt);
};

/**
 * What a star toggle shows: the favorite state the owner last chose while that choice has not failed, otherwise the
 * saved state of the view.
 */
export const shownFavorite = (saved: boolean, choice: Option.Option<boolean>, hasFailed: boolean) => {
  if (hasFailed) {
    return saved;
  }

  return Option.getOrElse(choice, Function.constant(saved));
};

/**
 * The accessible name of a star toggle, the same in both states: `aria-pressed` tells whether it is on.
 */
export const FAVORITE_LABEL = 'Favorite';
