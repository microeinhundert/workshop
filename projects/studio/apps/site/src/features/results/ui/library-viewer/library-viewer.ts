import { Command, Component, type View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { BUSY, failedFor, IDLE, isBusy } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Effect, Option, Predicate, Struct } from 'effect';

import { invalidatesGenerations } from '#src/features/generations/client/generation-commands.ts';
import { RepeatRequestSchema } from '#src/features/generations/model/generation-views.ts';
import { generationKey } from '#src/features/results/model/viewer-image.ts';
import type { LibraryViewerImagesEvents } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import { LibraryViewerImages } from '#src/features/results/ui/library-viewer-images/library-viewer-images.ts';
import { LibraryViewerEvents, LibraryViewerMessage, LibraryViewerModel, LibraryViewerProps, type LibraryViewerRepeatModel } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { acceptedRepeat, failedRepeat, mintedRepeat, repeatOf, restoredViewer, submittedRepeat } from '#src/features/results/ui/library-viewer/library-viewer-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { GENERATION_REF_KEYS, type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { freshRequestId } from '#src/shared/ui/request-intent.ts';

/**
 * Mints the request ID of the repeat of a generation from the platform's Web Crypto ({@link freshRequestId}).
 */
export const MintRequestId = Command.make(
  '@microeinhundert/studio-site/features/results/ui/library-viewer/library-viewer/MintRequestId',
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
 * Deletes the generation its arguments address and invalidates the `GENERATIONS_TAG` once its run ends (see
 * `invalidatesGenerations`). It answers with the viewer's own message, a failure included, which says whether the
 * deletion emptied the generation's group.
 */
export class DeleteGeneration extends Command.Service<DeleteGeneration>()('@microeinhundert/studio-site/features/results/ui/library-viewer/library-viewer/DeleteGeneration', {
  args: GenerationRefSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: LibraryViewerMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (address) => {
        return studioRpcClient.DeleteGeneration(address).pipe(
          settleCall({
            onFailure: (message) => {
              return LibraryViewerMessage.FailedDeleteGeneration({
                message,
              });
            },
            onSuccess: ({ emptiedGroup }) => {
              return LibraryViewerMessage.SucceededDeleteGeneration({
                emptiedGroup: Predicate.isNotUndefined(emptiedGroup),
              });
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
export class RepeatGeneration extends Command.Service<RepeatGeneration>()('@microeinhundert/studio-site/features/results/ui/library-viewer/library-viewer/RepeatGeneration', {
  args: RepeatRequestSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: LibraryViewerMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (request) => {
        const image = generationKey(request);

        return studioRpcClient.Repeat(request).pipe(
          settleCall({
            onFailure: (message) => {
              return LibraryViewerMessage.FailedRepeatGeneration({
                image,
                message,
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

/**
 * The command that submits the repeat of `generation`: under the request ID of the intent once it was minted, which a
 * retry reuses, else the one that mints it first.
 */
const repeatCommand = (generation: GenerationRef, { requestId }: LibraryViewerRepeatModel) => {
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
 * The viewer's message for each request of its images: the saves they hand up and the moves the viewer reports to
 * its page.
 */
const IMAGES_EVENTS: View.Child.EmitHandlers<typeof LibraryViewerImagesEvents.Type, typeof LibraryViewerMessage.Type> = {
  Closed: () => {
    return LibraryViewerMessage.ClosedImages();
  },
  ConfirmedDelete: () => {
    return LibraryViewerMessage.ConfirmedDeleteImages();
  },
  KeptImage: () => {
    return LibraryViewerMessage.KeptImageImages();
  },
  RequestedClose: () => {
    return LibraryViewerMessage.RequestedCloseImages();
  },
  RequestedDelete: ({ generation }) => {
    return LibraryViewerMessage.RequestedDeleteImages({
      generation,
    });
  },
  RequestedRepeat: ({ generation }) => {
    return LibraryViewerMessage.RequestedRepeatImages({
      generation,
    });
  },
  Showed: ({ index }) => {
    return LibraryViewerMessage.ShowedImages({
      index,
    });
  },
};

/**
 * The viewer of the library's images without its command layers, mounted for as long as the library page: its images
 * (`LibraryViewerImages`), which own the star and the Details sheet, and the saves they hand up, which outlive the
 * slide, the sheet and the dialog that asked for them. It repeats an image under one request ID per intent, reused on
 * a retry, and while an image's repeat runs it issues no other repeat of that image, whichever image is on screen in
 * the meantime, so an intent is paid once. It deletes the image its delete dialog was opened on, after which the
 * page's listing moves the viewer on to its neighbour, and it tells its page, with whether the deletion emptied the
 * image's group (`DeletedImage`).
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
      deletion: Option.none(),
      deletionProgress: IDLE,
      isDeleting: false,
      repeats: {},
    };
  },
  update: {
    ClosedImages: ($) => {
      return $.emit(LibraryViewerEvents.Closed());
    },
    CompletedMintRequestId: ($, { generation, requestId }) => {
      const image = generationKey(generation);

      if (!isBusy(repeatOf($.model.repeats, image).submission)) {
        return $.model;
      }

      return $.set(mintedRepeat($.model, image, requestId)).run(
        RepeatGeneration.make({
          ...generation,
          repeatRequestId: requestId,
        }),
      );
    },
    ConfirmedDeleteImages: ($) => {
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
    FailedDeleteGeneration: ($, { message }) => {
      return $.evolve({
        deletionProgress: failedFor(message),
      });
    },
    FailedRepeatGeneration: ($, { image, message }) => {
      return $.set(failedRepeat($.model, image, message));
    },
    KeptImageImages: ($) => {
      if (isBusy($.model.deletionProgress)) {
        return $.model;
      }

      return $.evolve({
        deletionProgress: IDLE,
        isDeleting: false,
      });
    },
    RequestedCloseImages: ($) => {
      return $.emit(LibraryViewerEvents.RequestedClose());
    },
    RequestedDeleteImages: ($, { generation }) => {
      return $.evolve({
        deletion: Option.some(generation),
        deletionProgress: IDLE,
        isDeleting: true,
      });
    },
    RequestedRepeatImages: ($, { generation }) => {
      const image = generationKey(generation);
      const repeat = repeatOf($.model.repeats, image);

      if (isBusy(repeat.submission)) {
        return $.model;
      }

      return $.set(submittedRepeat($.model, image)).run(repeatCommand(generation, repeat));
    },
    ShowedImages: ($, { index }) => {
      return $.emit(
        LibraryViewerEvents.Showed({
          index,
        }),
      );
    },
    SucceededDeleteGeneration: ($, { emptiedGroup }) => {
      return $.evolve({
        deletionProgress: IDLE,
        isDeleting: false,
      }).emit(
        LibraryViewerEvents.DeletedImage({
          emptiedGroup,
        }),
      );
    },
    SucceededRepeatGeneration: ($, { image, repeated }) => {
      return $.set(acceptedRepeat($.model, image, repeated));
    },
  },
  view: (h, model) => {
    return LibraryViewerImages(h, {
      onEmit: IMAGES_EVENTS,
      props: Struct.assign(h.props, model),
    });
  },
});

/**
 * The viewer, issuing its commands, and its images theirs, through the Studio RPC client the entry provides.
 */
export const LibraryViewer = LibraryViewerNoDeps.pipe(Component.provide([DeleteGeneration.layer, RepeatGeneration.layer]));
