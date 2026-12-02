import type { Command } from '@effect/ui';
import { Array, DateTime, Effect, Function, Match, Option, Schema, Struct, Tuple } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { FAVORITES_TAG } from '#src/shared/client/rpc/query-tags.ts';
import type { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { GENERATION_REF_KEYS, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The favorite state the owner chose for a generation: the generation, with the time it was marked when it is chosen
 * a favorite.
 */
export type FavoriteChoice = typeof FavoriteStateSchema.Type;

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
 * An entry of a group or a listing showing the chosen favorite state when it is the chosen generation.
 */
const chosenEntry = (choice: FavoriteChoice) => {
  return <Item extends Pick<FavoriteChoice, 'draftId' | 'favoritedAt' | 'requestId'>>(item: Item) => {
    if (!addresses(choice, item)) {
      return item;
    }

    return chosen(choice, item);
  };
};

/**
 * A listing page showing the chosen favorite state on the image card of the chosen generation; group cards carry no
 * favorite mark.
 */
const chosenListing = (choice: FavoriteChoice) => {
  const entry = chosenEntry(choice);

  return (page: ListingPage): ListingPage => {
    return {
      ...page,
      generations: Array.map(page.generations, (card) => {
        return Match.value(card).pipe(
          Match.when(
            {
              kind: 'group',
            },
            (group) => {
              return group;
            },
          ),
          Match.when(
            {
              kind: 'single',
            },
            (image) => {
              return entry(image);
            },
          ),
          Match.exhaustive,
        );
      }),
    };
  };
};

/**
 * A press of a star: the generation it stars and whether the press marks it a favorite.
 */
export const FavoritePressSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  favorite: Schema.Boolean,
});

/**
 * Reads the time of a press into the choice it saves: the generation with that time when it is chosen a favorite, the
 * generation alone otherwise. Each star's own `ReadPressTime` command runs it, queued per generation, so its choices
 * reach its save in the order they were pressed.
 */
export const readPressTime = (press: typeof FavoritePressSchema.Type) => {
  const ref = Struct.pick(press, GENERATION_REF_KEYS);
  const unmarked = Effect.succeed<FavoriteChoice>(ref);

  const marked = Effect.map(DateTime.now, (favoritedAt): FavoriteChoice => {
    return {
      ...ref,
      favoritedAt,
    };
  });

  if (!press.favorite) {
    return unmarked;
  }

  return marked;
};

/**
 * How the saves of one generation run: queued, in the order they were issued.
 */
const QUEUE: Command.Mode = 'queue';

/**
 * The options every save of a favorite choice is declared with: one queued run per generation carrying the chosen
 * state, so within one issuer the last choice is the one saved, and the refresh of every query that shows favorite
 * marks once a run ends. Each issuer declares its own `Command.Service` from them, answering with its own messages.
 *
 * From the moment a run is issued, the details, the group state and the library listings of the generation show the
 * chosen state, and keep showing it until their entries settle on the refetch the run's end starts; a failed run drops
 * its patch, so they show the saved state again.
 */
export const FAVORITE_SAVE = {
  args: FavoriteStateSchema,
  group: Tuple.make('draftId', 'requestId'),
  invalidates: () => {
    return [FAVORITES_TAG];
  },
  mode: QUEUE,
  optimistic: (choice: FavoriteChoice) => {
    return [
      ResultInfo.patch(Struct.pick(choice, GENERATION_REF_KEYS), (details) => {
        return chosen(choice, details);
      }),
      GroupStatus.patchAll((group) => {
        return {
          ...group,
          items: Array.map(group.items, chosenEntry(choice)),
        };
      }),
      ListImages.patchAll(chosenListing(choice)),
      ListFavorites.patchAll(chosenListing(choice)),
    ];
  },
};

/**
 * Saves a favorite choice through the Studio RPC client: marks the generation when the choice carries a favorite time
 * and unmarks it otherwise, answering with the state the Worker saved.
 */
export const saveFavoriteChoice = (client: StudioRpcClient['Service'], choice: FavoriteChoice) => {
  const address = Struct.pick(choice, GENERATION_REF_KEYS);

  return Option.match(Option.fromUndefinedOr(choice.favoritedAt), {
    onNone: () => {
      return client.Unfavorite(address);
    },
    onSome: () => {
      return client.Favorite(address);
    },
  });
};
