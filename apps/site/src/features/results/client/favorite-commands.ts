import { Command } from '@effect/ui';
import { Array, Struct } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { FAVORITES_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * The favorite state the owner chose for a generation: the generation, with the time it was marked when it is chosen
 * a favorite.
 */
type FavoriteChoice = typeof FavoriteStateSchema.Type;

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

  if (choice.favoritedAt === undefined) {
    return unmarked;
  }

  return {
    ...unmarked,
    favoritedAt: choice.favoritedAt,
  };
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
 * Saves the favorite state its arguments choose for a generation: a favorite when they carry the time it was marked,
 * none when they carry none. Every press of a star issues it, so runs of one generation queue in the order they were
 * chosen and the last choice is the one saved.
 *
 * While a run is queued or running, the details and group state of the generation show the chosen state; a failed
 * run drops its patch, so they show the saved state again. Once a run ends, every query that shows favorite marks is
 * refreshed and shows the time the Worker saved. The issuing component maps its answer and failure with
 * `Command.match`.
 */
export class SetFavorite extends Command.Service<SetFavorite>()('@studio/site/features/results/client/favorite-commands/SetFavorite', {
  args: FavoriteStateSchema,
  error: CallFailureSchema,
  group: ['draftId', 'requestId'],
  invalidates: () => {
    return [FAVORITES_TAG];
  },
  mode: 'queue',
  optimistic: (choice) => {
    return [
      ResultInfo.patch(Struct.pick(choice, ['draftId', 'requestId']), (details) => {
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
  success: FavoriteStateSchema,
}) {
  /**
   * The command answered by the Studio RPC client: it marks the generation when the choice carries a favorite time and
   * unmarks it otherwise.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (choice) => {
        const address = Struct.pick(choice, ['draftId', 'requestId']);

        if (choice.favoritedAt === undefined) {
          return client.Unfavorite(address);
        }

        return client.Favorite(address);
      };
    }),
  );
}
