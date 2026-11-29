import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';

/**
 * What the star is told: it was pressed, the time of a press was read into the choice it saves, and the save of a
 * choice ended, saved or failed with its message.
 */
export const FavoriteToggleMessage = UiSchema.TaggedEnum({
  ClickedToggle: {},
  CompletedReadPressTime: {
    choice: FavoriteStateSchema,
  },
  FailedSetFavorite: {
    message: Schema.String,
  },
  SucceededSetFavorite: {},
});

/**
 * Props of the star: the generation it stars, with its saved favorite time when it is a favorite.
 */
export const FavoriteToggleProps = Schema.Struct({
  generation: FavoriteStateSchema,
});

/**
 * What the star holds beside the saved state its props carry: the favorite state the owner last chose, until the
 * press time of that choice is read and its save is issued, whose optimistic patch then carries the choice in the
 * props until the save settles, and the failure of the last save, which its title names.
 */
export const FavoriteToggleModel = Schema.Struct({
  choice: Schema.Option(Schema.Boolean),
  failure: Schema.Option(Schema.String),
});
