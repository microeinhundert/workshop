import { Command } from '@effect/ui';
import { Effect, Struct } from 'effect';

import { invalidatesGenerations } from '#src/features/generations/client/generation-commands.ts';
import { RepeatRequestSchema } from '#src/features/generations/model/generation-views.ts';
import { FAVORITE_SAVE, FavoritePressSchema, readPressTime, saveFavoriteChoice } from '#src/features/results/client/favorite-choice.ts';
import { generationKey, type ImageKey } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerMessage } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { type CallFailure, callFailureMessage } from '#src/shared/model/call-failure.ts';
import { GENERATION_REF_KEYS, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';
import { freshRequestId } from '#src/shared/ui/request-intent.ts';

/**
 * The viewer's message once a favorite save of the image `image` ended: saved, or failed with its message.
 */
const settledFavorite = (image: ImageKey) => {
  return Effect.match({
    onFailure: (failure: CallFailure) => {
      return LibraryViewerMessage.FailedSetFavorite({
        image,
        message: callFailureMessage(failure),
      });
    },
    onSuccess: () => {
      return LibraryViewerMessage.SucceededSetFavorite();
    },
  });
};

/**
 * Reads the time of a press of the star into the choice it saves ({@link readPressTime}). Reads of one generation
 * queue, so its choices reach {@link SetFavorite} in the order they were pressed.
 */
export const ReadPressTime = Command.make(
  '@studio/site/features/results/ui/library-viewer/library-viewer-commands/ReadPressTime',
  {
    args: FavoritePressSchema.fields,
    group: ['draftId', 'requestId'],
    mode: 'queue',
  },
  (press) => {
    return Effect.map(readPressTime(press), (choice) => {
      return LibraryViewerMessage.CompletedReadPressTime({
        choice,
      });
    });
  },
);

/**
 * Saves the favorite state chosen on the star of the image on screen, declared as every favorite save is
 * ({@link FAVORITE_SAVE}): runs of one generation queue in the order the viewer issued them, and the viewer issues
 * every favorite save of the library page, so its last choice is the one saved.
 */
export class SetFavorite extends Command.Service<SetFavorite>()('@studio/site/features/results/ui/library-viewer/library-viewer-commands/SetFavorite', {
  ...FAVORITE_SAVE,
  success: LibraryViewerMessage,
}) {
  /**
   * The command answered by the Studio RPC client ({@link saveFavoriteChoice}).
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (choice) => {
        return saveFavoriteChoice(client, choice).pipe(settledFavorite(generationKey(choice)));
      };
    }),
  );
}

/**
 * Mints the request ID of the repeat of a generation from the platform's Web Crypto ({@link freshRequestId}).
 */
export const MintRequestId = Command.make(
  '@studio/site/features/results/ui/library-viewer/library-viewer-commands/MintRequestId',
  {
    args: GenerationRefSchema.fields,
  },
  (generation) => {
    return Effect.map(freshRequestId, (requestId) => {
      return LibraryViewerMessage.CompletedMintRequestId({
        generation,
        requestId,
      });
    });
  },
);

/**
 * Deletes the generation its arguments address, refreshing every query that shows generations, as the `generations`
 * reactivity key does for the Remix pages. It answers with the viewer's own message, a failure included.
 */
export class DeleteGeneration extends Command.Service<DeleteGeneration>()('@studio/site/features/results/ui/library-viewer/library-viewer-commands/DeleteGeneration', {
  args: GenerationRefSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: LibraryViewerMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (address) => {
        return client.DeleteGeneration(address).pipe(
          Effect.match({
            onFailure: (failure) => {
              return LibraryViewerMessage.FailedDeleteGeneration({
                message: callFailureMessage(failure),
              });
            },
            onSuccess: () => {
              return LibraryViewerMessage.SucceededDeleteGeneration();
            },
          }),
        );
      };
    }),
  );
}

/**
 * Repeats a generation into its group under the repeat request ID of its arguments, which the viewer mints once per
 * intent and reuses on every retry, so a retry never pays twice. It answers with the viewer's own message, keyed on
 * the image repeated.
 */
export class RepeatGeneration extends Command.Service<RepeatGeneration>()('@studio/site/features/results/ui/library-viewer/library-viewer-commands/RepeatGeneration', {
  args: RepeatRequestSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: LibraryViewerMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (request) => {
        const image = generationKey(request);

        return client.Repeat(request).pipe(
          Effect.match({
            onFailure: (failure) => {
              return LibraryViewerMessage.FailedRepeatGeneration({
                image,
                message: callFailureMessage(failure),
              });
            },
            onSuccess: (repeat) => {
              return LibraryViewerMessage.SucceededRepeatGeneration({
                image,
                repeated: Struct.pick(repeat, GENERATION_REF_KEYS),
              });
            },
          }),
        );
      };
    }),
  );
}
