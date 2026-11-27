import { Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { BUSY, failedFor, IDLE, isBusy } from '@studio/ui/lib/mutation-progress.ts';
import { Array, Option, Schema } from 'effect';

import { isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { generationKey, imageGeneration, imageKey, type ViewerImage, ViewerImageSchema } from '#src/features/results/model/viewer-image.ts';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.ts';
import { LibraryViewerActions, shownFavorite } from '#src/features/results/ui/library-viewer/library-viewer-actions.ts';
import { DeleteGeneration, MintRequestId, ReadPressTime, RepeatGeneration, SetFavorite } from '#src/features/results/ui/library-viewer/library-viewer-commands.ts';
import { LibraryViewerEvents, LibraryViewerMessage } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { actionsOf, FRESH_ACTIONS, isSubject, LibraryViewerModel, restoredViewer } from '#src/features/results/ui/library-viewer/library-viewer-state.ts';
import type { GenerationRef, RequestId } from '#src/shared/model/identifiers.ts';

/**
 * Props of the viewer: the images it shows, whether they are the placeholders of a listing still loading or the page
 * held while another loads, the position of the image on screen and whether it is open.
 */
export const LibraryViewerProps = Schema.Struct({
  images: Schema.Array(ViewerImageSchema),
  isPlaceholder: Schema.Boolean,
  isWaiting: Schema.Boolean,
  open: Schema.Boolean,
  shown: Schema.Int,
});

/**
 * The image on screen, if any.
 */
const shownImage = (props: typeof LibraryViewerProps.Type): Option.Option<ViewerImage> => {
  return Array.get(props.images, props.shown);
};

/**
 * The command that submits the repeat of `generation`: under the request ID of the intent once it was minted, which a
 * retry reuses, else the one that mints it first.
 */
const repeatOf = (generation: GenerationRef, requestId: Option.Option<RequestId>) => {
  return Option.match(requestId, {
    onNone: () => {
      return MintRequestId.make(generation);
    },
    onSome: (repeatRequestId) => {
      return RepeatGeneration.make({
        ...generation,
        repeatRequestId,
      });
    },
  });
};

/**
 * The viewer of the library's images without its command layers, mounted for as long as the library page: the
 * full-screen `ImageViewer`, open while its props say so, at the image they place on screen, with the actions of that
 * image. It owns those actions' state, so a save, a repeat or a deletion outlives the slide and the sheet that asked
 * for it, as the Remix saves outlived nothing but the navigation: the star saves the favorite state chosen, the Details
 * sheet shows the image's `ResultDetails` and submits the repeat they ask for under one request ID per intent, reused
 * on a retry, and the delete dialog deletes the image, after which the page's listing moves the viewer on to its
 * neighbour.
 */
export const LibraryViewerNoDeps = Html.component({
  events: LibraryViewerEvents,
  message: LibraryViewerMessage,
  model: LibraryViewerModel,
  name: 'LibraryViewer',
  props: LibraryViewerProps,
  restore: restoredViewer,
}).make({
  init: () => {
    return {
      ...FRESH_ACTIONS,
      deletion: Option.none(),
      deletionProgress: IDLE,
      isDeleting: false,
      subject: Option.none(),
    };
  },
  update: {
    ClickedConfirmDelete: ($) => {
      if (isBusy($.model.deletionProgress) || !$.model.isDeleting) {
        return $.model;
      }

      return Option.match($.model.deletion, {
        onNone: () => {
          return $.model;
        },
        onSome: (target) => {
          return $.evolve({
            deletionProgress: BUSY,
          }).run(DeleteGeneration.make(target));
        },
      });
    },
    ClickedDelete: ($) => {
      return Option.match(shownImage($.props), {
        onNone: () => {
          return $.model;
        },
        onSome: (image) => {
          return $.evolve({
            deletion: Option.some(imageGeneration(image)),
            deletionProgress: IDLE,
            isDeleting: true,
          });
        },
      });
    },
    ClickedFavorite: ($) => {
      return Option.match(shownImage($.props), {
        onNone: () => {
          return $.model;
        },
        onSome: (image) => {
          const model = actionsOf($.model, imageKey(image));
          const favorite = !shownFavorite(image, model);

          return $.set({
            ...model,
            choice: Option.some(favorite),
            favoriteFailure: Option.none(),
          }).run(
            ReadPressTime.make({
              ...imageGeneration(image),
              favorite,
            }),
          );
        },
      });
    },
    ClickedKeepImage: ($) => {
      if (isBusy($.model.deletionProgress)) {
        return $.model;
      }

      return $.evolve({
        deletionProgress: IDLE,
        isDeleting: false,
      });
    },
    CompletedMintRequestId: ($, { generation, requestId }) => {
      if (!isSubject($.model, generationKey(generation))) {
        return $.model;
      }

      return $.evolve({
        requestId: Option.some(requestId),
      }).run(
        RepeatGeneration.make({
          ...generation,
          repeatRequestId: requestId,
        }),
      );
    },
    CompletedReadPressTime: ($, { choice }) => {
      const isLastChoice = isSubject($.model, generationKey(choice)) && Option.contains($.model.choice, isFavorite(choice));

      return $.evolve({
        choice: (chosen) => {
          return Option.filter(chosen, () => {
            return !isLastChoice;
          });
        },
      }).run(SetFavorite.make(choice));
    },
    FailedDeleteGeneration: ($, { message }) => {
      return $.evolve({
        deletionProgress: failedFor(message),
      });
    },
    FailedRepeatGeneration: ($, { image, message }) => {
      if (!isSubject($.model, image)) {
        return $.model;
      }

      return $.evolve({
        submission: failedFor(message),
      });
    },
    FailedSetFavorite: ($, { image, message }) => {
      if (!isSubject($.model, image)) {
        return $.model;
      }

      return $.evolve({
        choice: Option.none(),
        favoriteFailure: Option.some(message),
      });
    },
    RequestedCloseDetails: ($) => {
      return $.evolve({
        isDetailsOpen: false,
      });
    },
    RequestedCloseViewer: ($) => {
      return $.evolve({
        isDetailsOpen: false,
      }).emit(LibraryViewerEvents.RequestedClose());
    },
    RequestedOpenDetails: ($) => {
      return Option.match(shownImage($.props), {
        onNone: () => {
          return $.model;
        },
        onSome: (image) => {
          return $.set({
            ...actionsOf($.model, imageKey(image)),
            isDetailsOpen: true,
          });
        },
      });
    },
    RequestedRepeatDetails: ($) => {
      return Option.match(shownImage($.props), {
        onNone: () => {
          return $.model;
        },
        onSome: (image) => {
          const model = actionsOf($.model, imageKey(image));

          if (isBusy(model.submission)) {
            return $.model;
          }

          return $.set({
            ...model,
            submission: BUSY,
          }).run(repeatOf(imageGeneration(image), model.requestId));
        },
      });
    },
    ShowedViewerImage: ($, { index }) => {
      return $.evolve({
        isDetailsOpen: (isOpen) => {
          return isOpen && index === $.props.shown;
        },
      }).emit(
        LibraryViewerEvents.Showed({
          index,
        }),
      );
    },
    SucceededDeleteGeneration: ($) => {
      return $.evolve({
        deletionProgress: IDLE,
        isDeleting: false,
      });
    },
    SucceededRepeatGeneration: ($, { image, repeated }) => {
      if (!isSubject($.model, image)) {
        return $.model;
      }

      return $.evolve({
        repeated: Option.some(repeated),
        requestId: Option.none(),
        submission: IDLE,
      });
    },
    SucceededSetFavorite: ($) => {
      return $.model;
    },
  },
  view: (h, model) => {
    const { open, ...stage } = h.props;

    return ImageViewer(h, {
      actions: (image) => {
        return LibraryViewerActions(h, image, actionsOf(model, imageKey(image)));
      },
      onClose: LibraryViewerMessage.RequestedCloseViewer(),
      onShow: (index) => {
        return LibraryViewerMessage.ShowedViewerImage({
          index,
        });
      },
      props: {
        ...stage,
        isOpen: open,
      },
    });
  },
});

/**
 * The viewer, issuing its commands through the Studio RPC client the entry provides.
 */
export const LibraryViewer = LibraryViewerNoDeps.pipe(Component.provide([DeleteGeneration.layer, RepeatGeneration.layer, SetFavorite.layer]));
