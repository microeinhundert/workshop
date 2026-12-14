import { Command, Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Effect, Layer, Option } from 'effect';
import { FetchHttpClient, HttpClient } from 'effect/http';

import { invalidatesGenerations } from '#src/features/generations/client/generation-commands.ts';
import { deleteImages } from '#src/features/results/client/image-deletions.ts';
import { downloadImages } from '#src/features/results/client/image-downloads.ts';
import { unfinishedNotice } from '#src/features/results/model/image-selection.ts';
import { askedDelete, DELETING, DOWNLOADING, IDLE_SELECTION, isAskingDelete, isDeleteDialogOpen, isSelectionRunning, keptImages } from '#src/features/results/model/selection-activity.ts';
import { generationKey } from '#src/features/results/model/viewer-image.ts';
import { LibrarySelectionBar } from '#src/features/results/ui/library-selection/library-selection-bar.ts';
import { LibrarySelectionEvents, LibrarySelectionMessage, LibrarySelectionModel, SelectedGenerationsSchema } from '#src/features/results/ui/library-selection/library-selection-messages.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';

/**
 * Saves the originals of the selected images, one after the other, and answers with the selection's own message, which
 * names the images it could not save.
 */
export class DownloadImages extends Command.Service<DownloadImages>()('@microeinhundert/studio-site/features/results/ui/library-selection/library-selection/DownloadImages', {
  args: SelectedGenerationsSchema,
  mode: 'queue',
  success: LibrarySelectionMessage,
}) {
  /**
   * The command, reading each download through the browser's `fetch`.
   */
  static readonly layer = this.toLayer(
    HttpClient.HttpClient.useSync((httpClient) => {
      return ({ generations }) => {
        return downloadImages(generations).pipe(
          Effect.provideService(HttpClient.HttpClient, httpClient),
          Effect.map((failed) => {
            return LibrarySelectionMessage.CompletedDownloadImages({
              failed,
            });
          }),
        );
      };
    }),
  ).pipe(Layer.provide(FetchHttpClient.layer));
}

/**
 * Deletes the selected images one after the other (each bounded in time, see `deleteImages`), each through the RPC the
 * viewer deletes an image with (so it is deleted as there), and invalidates the `GENERATIONS_TAG` once its run ends
 * (see `invalidatesGenerations`). It answers with the selection's own message, which names the images it could not
 * delete: one that fails does not stop the others.
 */
export class DeleteImages extends Command.Service<DeleteImages>()('@microeinhundert/studio-site/features/results/ui/library-selection/library-selection/DeleteImages', {
  args: SelectedGenerationsSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: LibrarySelectionMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return ({ generations }) => {
        return deleteImages(generations, studioRpcClient.DeleteGeneration).pipe(
          Effect.map((failed) => {
            return LibrarySelectionMessage.CompletedDeleteImages({
              deleted: Array.difference(Array.map(generations, generationKey), failed),
              failed,
            });
          }),
        );
      };
    }),
  );
}

/**
 * The selection of the library without its command layers: the bar that says how many images are selected and
 * downloads or deletes them, and the dialog that asks before it deletes. The images are the page's, which tells which
 * of them are selected (its props); the selection keeps no copy of them. A download saves the originals one after the
 * other, while either runs the other is not started.
 * A deletion tells its page which images it could not delete, which stay selected, with a notice.
 */
export const LibrarySelectionNoDeps = Html.component({
  events: LibrarySelectionEvents,
  message: LibrarySelectionMessage,
  model: LibrarySelectionModel,
  name: 'LibrarySelection',
  props: SelectedGenerationsSchema,
  restore: (model) => {
    return {
      ...model,
      activity: IDLE_SELECTION,
    };
  },
}).make({
  init: () => {
    return {
      activity: IDLE_SELECTION,
      notice: Option.none(),
    };
  },
  update: {
    ClickedDelete: ($) => {
      if (Array.isReadonlyArrayEmpty($.props.generations)) {
        return $.model;
      }

      return $.evolve({
        activity: askedDelete,
      });
    },
    ClickedDone: ($) => {
      if (isSelectionRunning($.model.activity)) {
        return $.model;
      }

      return $.emit(LibrarySelectionEvents.Ended());
    },
    ClickedDownload: ($) => {
      if (isSelectionRunning($.model.activity) || Array.isReadonlyArrayEmpty($.props.generations)) {
        return $.model;
      }

      return $.evolve({
        activity: DOWNLOADING,
        notice: Option.none(),
      })
        .emit(
          LibrarySelectionEvents.ChangedBusy({
            isBusy: true,
          }),
        )
        .run(
          DownloadImages.make({
            generations: $.props.generations,
          }),
        );
    },
    CompletedDeleteImages: ($, { deleted, failed }) => {
      return $.evolve({
        activity: IDLE_SELECTION,
        notice: unfinishedNotice(failed.length, 'deleted'),
      })
        .emit(
          LibrarySelectionEvents.ChangedBusy({
            isBusy: false,
          }),
        )
        .emit(
          LibrarySelectionEvents.Deleted({
            deleted,
          }),
        );
    },
    CompletedDownloadImages: ($, { failed }) => {
      return $.evolve({
        activity: IDLE_SELECTION,
        notice: unfinishedNotice(failed.length, 'downloaded'),
      }).emit(
        LibrarySelectionEvents.ChangedBusy({
          isBusy: false,
        }),
      );
    },
    ConfirmedDelete: ($) => {
      if (!isAskingDelete($.model.activity)) {
        return $.model;
      }

      return $.evolve({
        activity: DELETING,
        notice: Option.none(),
      })
        .emit(
          LibrarySelectionEvents.ChangedBusy({
            isBusy: true,
          }),
        )
        .run(
          DeleteImages.make({
            generations: $.props.generations,
          }),
        );
    },
    KeptImages: ($) => {
      return $.evolve({
        activity: keptImages,
      });
    },
  },
  view: (h, model) => {
    return LibrarySelectionBar(h, {
      props: {
        count: h.props.generations.length,
        isBusy: isSelectionRunning(model.activity),
        isDeleting: isDeleteDialogOpen(model.activity),
        notice: model.notice,
      },
    });
  },
});

/**
 * The selection, issuing its commands: the downloads through the browser's `fetch`, the deletion through the Studio RPC
 * client the entry provides.
 */
export const LibrarySelection = LibrarySelectionNoDeps.pipe(Component.provide([DeleteImages.layer, DownloadImages.layer]));
