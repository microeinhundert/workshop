import { Command, Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Effect, Option, Schema, Struct } from 'effect';

import { isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { FAVORITE_SAVE, FavoritePressSchema, readPressTime, saveFavoriteChoice } from '#src/features/results/client/favorite-choice.ts';
import { generationKey, imageGeneration, type ImageKey, imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.ts';
import { LibraryViewerImagesActions, shownFavorite } from '#src/features/results/ui/library-viewer-images/library-viewer-images-actions.ts';
import { LibraryViewerImagesEvents, LibraryViewerImagesMessage } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import { actionsOf, FRESH_ACTIONS, isSubject, LibraryViewerImagesModel, restoredViewerImages } from '#src/features/results/ui/library-viewer-images/library-viewer-images-state.ts';
import { LibraryViewerProps } from '#src/features/results/ui/library-viewer/library-viewer-props.ts';
import { LibraryViewerModel, repeatOf } from '#src/features/results/ui/library-viewer/library-viewer-state.ts';
import { ViewerStage } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';
import { PageHeaderBack } from '#src/shared/ui/page-header/page-header.ts';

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
  '@studio/site/features/results/ui/library-viewer-images/library-viewer-images/ReadPressTime',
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
export class SetFavorite extends Command.Service<SetFavorite>()('@studio/site/features/results/ui/library-viewer-images/library-viewer-images/SetFavorite', {
  ...FAVORITE_SAVE,
  success: LibraryViewerImagesMessage,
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
 * Props of the viewer's images: the viewer's own props, then the saves the viewer owns, which outlive the images'
 * controls: the repeat of every image repeated and the delete dialog's state.
 */
export const LibraryViewerImagesProps = Schema.Struct(Struct.assign(LibraryViewerProps.fields, LibraryViewerModel.fields));

/**
 * The image on screen, if any.
 */
const shownImage = (props: typeof LibraryViewerImagesProps.Type): Option.Option<ViewerImage> => {
  return Array.get(props.images, props.shown);
};

/**
 * The message of the viewer's images once their strip showed the image at the given position.
 */
const showedAt = (index: number) => {
  return LibraryViewerImagesMessage.ShowedViewerImage({
    index,
  });
};

/**
 * The actions of an image on screen: its star and Details sheet, which the images own, its repeat and the delete
 * dialog, which the viewer owns.
 */
const imageActions = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, model: typeof LibraryViewerImagesModel.Type, props: typeof LibraryViewerImagesProps.Type) => {
  return (image: ViewerImage) => {
    return LibraryViewerImagesActions(h, {
      props: {
        ...actionsOf(model, imageKey(image)),
        ...repeatOf(props.repeats, imageKey(image)),
        deletion: props.deletion,
        deletionProgress: props.deletionProgress,
        image,
        isDeleting: props.isDeleting,
      },
    });
  };
};

/**
 * The actions of an image once it loaded, and none for its stand-in, which has nothing to save or delete.
 */
const loadedActions = <Actions>(isPlaceholder: boolean, actions: (image: ViewerImage) => Actions) => {
  return (image: ViewerImage) => {
    if (isPlaceholder) {
      return [];
    }

    return actions(image);
  };
};

/**
 * The viewer's images without their command layers, mounted for as long as the viewer: the full-screen `ImageViewer`,
 * open while its props say so, at the image they place on screen, with the actions of that image; or, with a `back`
 * address, its stage as the page itself, led by the page's back link, whose actions wait for the image to load. They own the star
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
  update: {
    ClickedConfirmDelete: ($) => {
      return $.emit(LibraryViewerImagesEvents.ConfirmedDelete());
    },
    ClickedDelete: ($) => {
      return Option.match(shownImage($.props), {
        onNone: () => {
          return $.model;
        },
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
          return $.emit(
            LibraryViewerImagesEvents.RequestedRepeat({
              generation: imageGeneration(image),
            }),
          );
        },
      });
    },
    ShowedViewerImage: ($, { index }) => {
      return $.evolve({
        isDetailsOpen: (isOpen) => {
          return isOpen && index === $.props.shown;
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
    const actions = imageActions(h, model, h.props);
    const stage = Struct.pick(h.props, ['images', 'isPlaceholder', 'isWaiting', 'shown']);

    return Option.match(Option.fromUndefinedOr(h.props.back), {
      onNone: () => {
        return ImageViewer(h, {
          actions,
          onClose: LibraryViewerImagesMessage.RequestedCloseViewer(),
          onShow: showedAt,
          props: {
            ...stage,
            isOpen: h.props.open,
          },
        });
      },
      onSome: (href) => {
        return ViewerStage(h, {
          actions: loadedActions(stage.isPlaceholder, actions),
          close: PageHeaderBack(h, {
            props: {
              href,
            },
          }),
          onShow: showedAt,
          props: stage,
        });
      },
    });
  },
});

/**
 * The viewer's images, issuing their favorite saves through the Studio RPC client the entry provides.
 */
export const LibraryViewerImages = LibraryViewerImagesNoDeps.pipe(Component.provide([SetFavorite.layer]));
