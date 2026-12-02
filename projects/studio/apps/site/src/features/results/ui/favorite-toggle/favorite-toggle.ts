import type { Html } from '@effect/ui/html';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { ActionPillButton } from '@microeinhundert/studio-ui/shared/ui/action-pill/action-pill.ts';
import { Function, Option } from 'effect';

import { FAVORITE_LABEL } from '#src/features/generations/model/favorite-display.ts';

/**
 * Props of {@link FavoriteToggleStar}: whether it shows a favorite, and the failure of the last save, which its title
 * names.
 */
export interface FavoriteToggleStarProps {
  readonly failure: Option.Option<string>;
  readonly isFavorite: boolean;
}

/**
 * Options of {@link FavoriteToggleStar}: the message a press sends and its props.
 */
export interface FavoriteToggleStarOptions<Msg> {
  readonly onPress: Msg;
  readonly props: FavoriteToggleStarProps;
}

/**
 * The star button of a favorite toggle: pressed while it shows a favorite, named "Favorite" in both states, and titled
 * with the failure of the last save, if any. Its owner keeps the choice and saves it, so the library viewer, whose
 * saves must outlive the slide, draws it.
 */
export const FavoriteToggleStar = <Msg>(h: Html.H<Msg>, options: FavoriteToggleStarOptions<Msg>) => {
  const { failure, isFavorite: isShownFavorite } = options.props;

  return ActionPillButton(h, {
    props: {
      label: FAVORITE_LABEL,
    },
  })
    .attrs({
      'aria-pressed': String(isShownFavorite),
      title: Option.getOrElse(failure, Function.constant(FAVORITE_LABEL)),
    })
    .on('click', options.onPress)
    .children(StarIcon(h));
};
