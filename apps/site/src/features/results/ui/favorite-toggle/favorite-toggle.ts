import { Command, Component, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { StarIcon } from '@studio/icons/views/star.ts';
import { Array, DateTime, Effect, Function, Option, Schema, Struct } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { favoriteLabel, isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { type CallFailure, callFailureMessage } from '#src/shared/model/call-failure.ts';
import { GENERATION_REF_KEYS, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { FAVORITES_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

import styles from '#src/features/results/ui/favorite-toggle/favorite-toggle.module.css';

/**
 * The favorite state the owner chose for a generation: the generation, with the time it was marked when it is chosen
 * a favorite.
 */
type FavoriteChoice = typeof FavoriteStateSchema.Type;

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
 * Whether the choice addresses the generation a view shows.
 */
const addresses = (choice: FavoriteChoice, view: Pick<FavoriteChoice, 'draftId' | 'requestId'>) => {
  return view.draftId === choice.draftId && view.requestId === choice.requestId;
};

/**
 * A view of the chosen generation showing the chosen favorite state: the chosen favorite time, or none once unmarked.
 */
const chosen = <View extends Partial<Pick<FavoriteChoice, 'favoritedAt'>>>(choice: FavoriteChoice, view: View) => {
  const unmarked = Struct.omit(view, ['favoritedAt']);

  return Option.match(Option.fromUndefinedOr(choice.favoritedAt), {
    onNone: Function.constant(unmarked),
    onSome: (favoritedAt) => {
      return {
        ...unmarked,
        favoritedAt,
      };
    },
  });
};

/**
 * A group member's entry showing the chosen favorite state when it is the chosen generation.
 */
const chosenMember = (choice: FavoriteChoice) => {
  return <Item extends Pick<FavoriteChoice, 'draftId' | 'favoritedAt' | 'requestId'>>(item: Item) => {
    if (!addresses(choice, item)) {
      return item;
    }

    return chosen(choice, item);
  };
};

/**
 * The star's message once a save ended: saved, or failed with its message.
 */
const settledFavorite = Effect.match({
  onFailure: (failure: CallFailure) => {
    return FavoriteToggleMessage.FailedSetFavorite({
      message: callFailureMessage(failure),
    });
  },
  onSuccess: () => {
    return FavoriteToggleMessage.SucceededSetFavorite();
  },
});

/**
 * Reads the time of a press into the choice it saves: the generation with that time when it is chosen a favorite, the
 * generation alone otherwise. Reads of one generation queue, so its choices reach {@link SetFavorite} in the order they
 * were pressed.
 */
export const ReadPressTime = Command.make(
  '@studio/site/features/results/ui/favorite-toggle/favorite-toggle/ReadPressTime',
  {
    args: {
      ...GenerationRefSchema.fields,
      favorite: Schema.Boolean,
    },
    group: ['draftId', 'requestId'],
    mode: 'queue',
  },
  (press) => {
    const ref = Struct.pick(press, GENERATION_REF_KEYS);
    const unmarked = Effect.succeed<FavoriteChoice>(ref);

    const marked = Effect.map(DateTime.now, (favoritedAt): FavoriteChoice => {
      return {
        ...ref,
        favoritedAt,
      };
    });

    return Effect.map(press.favorite ? marked : unmarked, (choice) => {
      return FavoriteToggleMessage.CompletedReadPressTime({
        choice,
      });
    });
  },
);

/**
 * Saves the favorite state its arguments choose for a generation: a favorite when they carry the time it was marked,
 * none when they carry none. Every press of a star issues it, so runs of one generation queue in the order they were
 * chosen and the last choice is the one saved.
 *
 * From the moment a run is issued, the details and group state of the generation show the chosen state, and keep
 * showing it until their entries settle on the refetch the run's end starts; a failed run drops its patch, so they
 * show the saved state again. Once a run ends, every query that shows favorite marks is refreshed and shows the time
 * the Worker saved. It answers with the star's own message, a failure included.
 */
export class SetFavorite extends Command.Service<SetFavorite>()('@studio/site/features/results/ui/favorite-toggle/favorite-toggle/SetFavorite', {
  args: FavoriteStateSchema,
  group: ['draftId', 'requestId'],
  invalidates: () => {
    return [FAVORITES_TAG];
  },
  mode: 'queue',
  optimistic: (choice) => {
    return [
      ResultInfo.patch(Struct.pick(choice, GENERATION_REF_KEYS), (details) => {
        return chosen(choice, details);
      }),
      GroupStatus.patchAll((group) => {
        return {
          ...group,
          items: Array.map(group.items, chosenMember(choice)),
        };
      }),
    ];
  },
  success: FavoriteToggleMessage,
}) {
  /**
   * The command answered by the Studio RPC client: it marks the generation when the choice carries a favorite time and
   * unmarks it otherwise.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (choice) => {
        const address = Struct.pick(choice, GENERATION_REF_KEYS);

        return Option.match(Option.fromUndefinedOr(choice.favoritedAt), {
          onNone: () => {
            return client.Unfavorite(address).pipe(settledFavorite);
          },
          onSome: () => {
            return client.Favorite(address).pipe(settledFavorite);
          },
        });
      };
    }),
  );
}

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
    const isShownFavorite = shownFavorite(h.props, model);
    const label = favoriteLabel(isShownFavorite);

    return h.button
      .attrs({
        'aria-label': label,
        'aria-pressed': String(isShownFavorite),
        title: Option.getOrElse(model.failure, Function.constant(label)),
        type: 'button',
      })
      .class(styles.toggle)
      .on('click', FavoriteToggleMessage.ClickedToggle())
      .children(StarIcon(h));
  },
});

/**
 * The star, saving its choices through the Studio RPC client the entry provides.
 */
export const FavoriteToggle = FavoriteToggleNoDeps.pipe(Component.provide(SetFavorite.layer));
