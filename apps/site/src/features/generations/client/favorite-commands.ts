import { Command } from '@effect/ui';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { FAVORITES_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * Marks the generation its arguments address a favorite, then refreshes every query that shows favorite marks. Marks
 * of one generation run one after the other. It declares no optimistic patch: as with the Remix star, the star that
 * issues it keeps the chosen state in its own Model and shows it while the run lasts, so a failure shows the saved
 * state again. The issuing component maps its answer and failure with `Command.match`.
 */
export class MarkFavorite extends Command.Service<MarkFavorite>()('@studio/site/features/generations/client/favorite-commands/MarkFavorite', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  group: ['draftId', 'requestId'],
  invalidates: () => {
    return [FAVORITES_TAG];
  },
  mode: 'queue',
  success: FavoriteStateSchema,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (address) => {
        return client.Favorite(address);
      };
    }),
  );
}

/**
 * Unmarks the favorite its arguments address, then refreshes every query that shows favorite marks; as
 * {@link MarkFavorite}, in the same order of runs per generation.
 */
export class UnmarkFavorite extends Command.Service<UnmarkFavorite>()('@studio/site/features/generations/client/favorite-commands/UnmarkFavorite', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  group: ['draftId', 'requestId'],
  invalidates: () => {
    return [FAVORITES_TAG];
  },
  mode: 'queue',
  success: FavoriteStateSchema,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (address) => {
        return client.Unfavorite(address);
      };
    }),
  );
}
