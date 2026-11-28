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
 * The accessible label of a star toggle: what pressing it does.
 */
export const favoriteLabel = (isShownFavorite: boolean) => {
  if (isShownFavorite) {
    return 'Remove from favorites';
  }

  return 'Add to favorites';
};
