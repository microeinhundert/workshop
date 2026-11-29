import { Command, Component, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { StarIcon } from '@studio/icons/views/star.ts';
import { Effect, Function, Option, Schema, Struct } from 'effect';

import { favoriteLabel, isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { FAVORITE_SAVE, FavoritePressSchema, readPressTime, saveFavoriteChoice } from '#src/features/results/client/favorite-choice.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { GENERATION_REF_KEYS } from '#src/shared/model/identifiers.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

import styles from '#src/features/results/ui/favorite-toggle/favorite-toggle.module.css';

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

/**
 * The star's message once a save ended: saved, or failed with its message.
 */
const settledFavorite = settleCall({
  onFailure: (message) => {
    return FavoriteToggleMessage.FailedSetFavorite({
      message,
    });
  },
  onSuccess: () => {
    return FavoriteToggleMessage.SucceededSetFavorite();
  },
});

/**
 * Reads the time of a press of the star into the choice it saves ({@link readPressTime}). Reads of one generation
 * queue, so its choices reach {@link SetFavorite} in the order they were pressed.
 */
export const ReadPressTime = Command.make(
  '@studio/site/features/results/ui/favorite-toggle/favorite-toggle/ReadPressTime',
  {
    args: FavoritePressSchema.fields,
    group: ['draftId', 'requestId'],
    mode: 'queue',
  },
  (press) => {
    return Effect.map(readPressTime(press), (choice) => {
      return FavoriteToggleMessage.CompletedReadPressTime({
        choice,
      });
    });
  },
);

/**
 * Saves the favorite state the star's owner chose for a generation, declared as every favorite save is
 * ({@link FAVORITE_SAVE}): runs of one generation queue in the order this star issued them, so its last choice is the
 * one saved, and the chosen state shows from the run's issue. It answers with the star's own message, a failure
 * included.
 */
export class SetFavorite extends Command.Service<SetFavorite>()('@studio/site/features/results/ui/favorite-toggle/favorite-toggle/SetFavorite', {
  ...FAVORITE_SAVE,
  success: FavoriteToggleMessage,
}) {
  /**
   * The command answered by the Studio RPC client ({@link saveFavoriteChoice}).
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (choice) => {
        return saveFavoriteChoice(client, choice).pipe(settledFavorite);
      };
    }),
  );
}

/**
 * What {@link FavoriteToggleStar} shows: whether it shows a favorite, and the failure of the last save, which its title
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
 * The star button of a favorite toggle: pressed while it shows a favorite, named for what a press does, and titled
 * with the failure of the last save, if any. Its owner keeps the choice and saves it, so the library viewer, whose
 * saves must outlive the slide, draws it too.
 */
export const FavoriteToggleStar = <Msg>(h: Html.H<Msg>, options: FavoriteToggleStarOptions<Msg>) => {
  const { failure, isFavorite: isShownFavorite } = options.props;
  const label = favoriteLabel(isShownFavorite);

  return h.button
    .attrs({
      'aria-label': label,
      'aria-pressed': String(isShownFavorite),
      title: Option.getOrElse(failure, Function.constant(label)),
      type: 'button',
    })
    .class(styles.toggle)
    .on('click', options.onPress)
    .children(StarIcon(h));
};

/**
 * Whether the star shows a favorite: the state the owner last chose while its save is not yet issued, else the state
 * its props carry, which the save's optimistic patch holds at the choice until the save settles.
 */
const shownFavorite = (props: typeof FavoriteToggleProps.Type, model: typeof FavoriteToggleModel.Type) => {
  return Option.getOrElse(model.choice, () => {
    return isFavorite(props.generation);
  });
};

/**
 * The star without its command layer, which marks a generation a favorite or unmarks it. It shows the chosen state
 * at once and saves it with {@link SetFavorite}; when the save fails, it shows the saved state again and names the
 * failure in its title. Every press is saved in turn, so the last press is the state that stays.
 */
export const FavoriteToggleNoDeps = Html.component({
  message: FavoriteToggleMessage,
  model: FavoriteToggleModel,
  name: 'FavoriteToggle',
  props: FavoriteToggleProps,
  restore: () => {
    return FavoriteToggleModel.make({
      choice: Option.none(),
      failure: Option.none(),
    });
  },
}).make({
  init: () => {
    return {
      choice: Option.none(),
      failure: Option.none(),
    };
  },
  update: {
    ClickedToggle: ($) => {
      const favorite = !shownFavorite($.props, $.model);

      return $.evolve({
        choice: Option.some(favorite),
        failure: Option.none(),
      }).run(
        ReadPressTime.make({
          ...Struct.pick($.props.generation, GENERATION_REF_KEYS),
          favorite,
        }),
      );
    },
    CompletedReadPressTime: ($, { choice }) => {
      const isLastChoice = Option.contains($.model.choice, isFavorite(choice));

      return $.evolve({
        choice: isLastChoice ? Option.none() : $.model.choice,
      }).run(SetFavorite.make(choice));
    },
    FailedSetFavorite: ($, { message }) => {
      return $.evolve({
        choice: Option.none(),
        failure: Option.some(message),
      });
    },
    SucceededSetFavorite: ($) => {
      return $.model;
    },
  },
  view: (h, model) => {
    return FavoriteToggleStar(h, {
      onPress: FavoriteToggleMessage.ClickedToggle(),
      props: {
        failure: model.failure,
        isFavorite: shownFavorite(h.props, model),
      },
    });
  },
});

/**
 * The star, saving its choices through the Studio RPC client the entry provides.
 */
export const FavoriteToggle = FavoriteToggleNoDeps.pipe(Component.provide(SetFavorite.layer));
