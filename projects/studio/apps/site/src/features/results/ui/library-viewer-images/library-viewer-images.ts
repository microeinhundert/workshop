import { Command, Component, Router } from '@effect/ui';
import { Html, HtmlSubscription } from '@effect/ui/html';
import { Effect, Function, Option } from 'effect';

import { isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { FAVORITE_SAVE, FavoritePressSchema, readPressTime, saveFavoriteChoice } from '#src/features/results/client/favorite-choice.ts';
import { downloadHref } from '#src/features/results/client/image-file-links.ts';
import { generationKey, imageGeneration, imageKey } from '#src/features/results/model/viewer-image.ts';
import { shownFavorite } from '#src/features/results/ui/library-viewer-images/library-viewer-images-actions.ts';
import { LibraryViewerImagesContent } from '#src/features/results/ui/library-viewer-images/library-viewer-images-content.ts';
import { LibraryViewerImagesEvents, LibraryViewerImagesMessage, LibraryViewerImagesModel, LibraryViewerImagesProps } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import { actionsOf, FRESH_ACTIONS, isRepeatingShown, isSubject, neighbourOf, restoredViewerImages, shownImage, shownReadyImage, VIEWER_KEYS } from '#src/features/results/ui/library-viewer-images/library-viewer-images-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { isOpen } from '#src/shared/model/confirmation.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * The message of the viewer's images once a favorite save of the image `image` ended: saved, or failed with its
 * message.
 */
const settledFavorite = (image: ImageKey) => {
  return settleCall({
    onFailure: (message) => {
      return LibraryViewerImagesMessage.FailedSetFavorite({
        image,
        message,
      });
    },
    onSuccess: () => {
      return LibraryViewerImagesMessage.SucceededSetFavorite();
    },
  });
};

/**
 * Reads the time of a press of the star into the choice it saves ({@link readPressTime}). Reads of one generation
 * queue, so its choices reach {@link SetFavorite} in the order they were pressed.
 */
export const ReadPressTime = Command.make(
  '@microeinhundert/studio-site/features/results/ui/library-viewer-images/library-viewer-images/ReadPressTime',
  {
    args: FavoritePressSchema.fields,
    group: ['draftId', 'requestId'],
    mode: 'queue',
  },
  (press) => {
    return Effect.map(readPressTime(press), (choice) => {
      return LibraryViewerImagesMessage.CompletedReadPressTime({
        choice,
      });
    });
  },
);

/**
 * Saves the favorite state chosen on the star of the image on screen, declared as every favorite save is
 * ({@link FAVORITE_SAVE}): runs of one generation queue in the order the viewer's images issued them, and they issue
 * every favorite save of the library page, so its last choice is the one saved.
 */
export class SetFavorite extends Command.Service<SetFavorite>()('@microeinhundert/studio-site/features/results/ui/library-viewer-images/library-viewer-images/SetFavorite', {
  ...FAVORITE_SAVE,
  success: LibraryViewerImagesMessage,
}) {
  /**
   * The command answered by the Studio RPC client ({@link saveFavoriteChoice}).
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (choice) => {
        return saveFavoriteChoice(studioRpcClient, choice).pipe(settledFavorite(generationKey(choice)));
      };
    }),
  );
}

/**
 * The viewer's images without their command layers, mounted for as long as the viewer and drawn by
 * `LibraryViewerImagesContent`. They own the star
 * and the Details sheet, so a favorite save outlives the slide and the sheet that asked for it: the star saves the
 * favorite state chosen. A repeat and a deletion they hand up to the viewer, which outlives them both.
 */
export const LibraryViewerImagesNoDeps = Html.component({
  events: LibraryViewerImagesEvents,
  message: LibraryViewerImagesMessage,
  model: LibraryViewerImagesModel,
  name: 'LibraryViewerImages',
  props: LibraryViewerImagesProps,
  restore: restoredViewerImages,
}).make({
  init: () => {
    return {
      ...FRESH_ACTIONS,
      subject: Option.none(),
    };
  },
  subscriptions: ($) => {
    return [$.props.open && !isOpen($.props.deletion) && !$.props.isPlaceholder && !isRepeatingShown($.model, $.props) && HtmlSubscription.shortcuts(VIEWER_KEYS)];
  },
  update: {
    ClickedConfirmDelete: ($) => {
      return $.emit(LibraryViewerImagesEvents.ConfirmedDelete());
    },
    ClickedConfirmRepeat: ($) => {
      const subject = Option.filter(shownImage($.props), (image) => {
        return $.model.isRepeating && isSubject($.model, imageKey(image));
      });

      return Option.match(subject, {
        onNone: Function.constant($.model),
        onSome: (image) => {
          return $.evolve({
            isRepeating: false,
          }).emit(
            LibraryViewerImagesEvents.RequestedRepeat({
              generation: imageGeneration(image),
            }),
          );
        },
      });
    },
    ClickedDelete: ($) => {
      return Option.match(shownImage($.props), {
        onNone: Function.constant($.model),
        onSome: (image) => {
          return $.emit(
            LibraryViewerImagesEvents.RequestedDelete({
              generation: imageGeneration(image),
            }),
          );
        },
      });
    },
    ClickedFavorite: ($) => {
      return Option.match(shownReadyImage($.props), {
        onNone: Function.constant($.model),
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
    ClosedViewer: ($) => {
      return $.emit(LibraryViewerImagesEvents.Closed());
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
    FailedSetFavorite: ($, { image, message }) => {
      if (!isSubject($.model, image)) {
        return $.model;
      }

      return $.evolve({
        choice: Option.none(),
        favoriteFailure: Option.some(message),
      });
    },
    KeptImage: ($) => {
      return $.emit(LibraryViewerImagesEvents.KeptImage());
    },
    KeptRepeat: ($) => {
      return $.evolve({
        isRepeating: false,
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
      }).emit(LibraryViewerImagesEvents.RequestedClose());
    },
    RequestedDownload: ($) => {
      return Option.match(shownReadyImage($.props), {
        onNone: Function.constant($.model),
        onSome: (image) => {
          return $.run(
            Router.Load.make({
              href: downloadHref(imageGeneration(image)),
            }).pipe(Command.asNoop),
          );
        },
      });
    },
    RequestedOpenDetails: ($) => {
      return Option.match(shownImage($.props), {
        onNone: Function.constant($.model),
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
        onNone: Function.constant($.model),
        onSome: (image) => {
          return $.set({
            ...actionsOf($.model, imageKey(image)),
            isRepeating: true,
          });
        },
      });
    },
    RequestedStep: ($, { step }) => {
      return Option.match(neighbourOf($.props, step), {
        onNone: Function.constant($.model),
        onSome: (index) => {
          return $.evolve({
            isDetailsOpen: false,
          }).emit(
            LibraryViewerImagesEvents.Showed({
              index,
            }),
          );
        },
      });
    },
    RequestedToggleDetails: ($) => {
      return Option.match(shownReadyImage($.props), {
        onNone: Function.constant($.model),
        onSome: (image) => {
          const model = actionsOf($.model, imageKey(image));

          return $.set({
            ...model,
            isDetailsOpen: !model.isDetailsOpen,
          });
        },
      });
    },
    ShowedViewerImage: ($, { index }) => {
      return $.evolve({
        isDetailsOpen: (isDetailsOpen) => {
          return isDetailsOpen && index === $.props.shown;
        },
      }).emit(
        LibraryViewerImagesEvents.Showed({
          index,
        }),
      );
    },
    SucceededSetFavorite: ($) => {
      return $.model;
    },
  },
  view: (h, model) => {
    return LibraryViewerImagesContent(h, {
      props: {
        model,
        viewer: h.props,
      },
    });
  },
});

/**
 * The viewer's images, issuing their favorite saves through the Studio RPC client the entry provides.
 */
export const LibraryViewerImages = LibraryViewerImagesNoDeps.pipe(Component.provide([SetFavorite.layer]));
