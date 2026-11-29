import { Option } from 'effect';

import { isFavorite } from '#src/features/generations/model/favorite-display.ts';
import type { FavoriteToggleModel, FavoriteToggleProps } from '#src/features/results/ui/favorite-toggle/favorite-toggle-messages.ts';

/**
 * Whether the star shows a favorite: the state the owner last chose while its save is not yet issued, else the state
 * its props carry, which the save's optimistic patch holds at the choice until the save settles.
 */
export const shownFavorite = (props: typeof FavoriteToggleProps.Type, model: typeof FavoriteToggleModel.Type) => {
  return Option.getOrElse(model.choice, () => {
    return isFavorite(props.generation);
  });
};
