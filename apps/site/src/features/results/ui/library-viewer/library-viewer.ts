import { Command, Component, type View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { BUSY, failedFor, IDLE, isBusy } from '@studio/ui/lib/mutation-progress.ts';
import { Effect, Option, Struct } from 'effect';

import { invalidatesGenerations } from '#src/features/generations/client/generation-commands.ts';
import { RepeatRequestSchema } from '#src/features/generations/model/generation-views.ts';
import { generationKey } from '#src/features/results/model/viewer-image.ts';
import type { LibraryViewerImagesEvents } from '#src/features/results/ui/library-viewer/library-viewer-images-messages.ts';
import { LibraryViewerImages } from '#src/features/results/ui/library-viewer/library-viewer-images.ts';
import { LibraryViewerEvents, LibraryViewerMessage } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { LibraryViewerProps } from '#src/features/results/ui/library-viewer/library-viewer-props.ts';
import { acceptedRepeat, failedRepeat, LibraryViewerModel, type LibraryViewerRepeat, mintedRepeat, repeatOf, restoredViewer, submittedRepeat } from '#src/features/results/ui/library-viewer/library-viewer-state.ts';
import { callFailureMessage } from '#src/shared/model/call-failure.ts';
import { GENERATION_REF_KEYS, type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';
import { freshRequestId } from '#src/shared/ui/request-intent.ts';

/**
 * Mints the request ID of the repeat of a generation from the platform's Web Crypto ({@link freshRequestId}).
 */
export const MintRequestId = Command.make(
  '@studio/site/features/results/ui/library-viewer/library-viewer/MintRequestId',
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
 * reactivity key does for the Remix pages. It answers with the viewer's own message, a failure included, which says
 * whether the deletion emptied the generation's group.
 */
export class DeleteGeneration extends Command.Service<DeleteGeneration>()('@studio/site/features/results/ui/library-viewer/library-viewer/DeleteGeneration', {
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
            onSuccess: ({ emptiedGroup }) => {
              return LibraryViewerMessage.SucceededDeleteGeneration({
                emptiedGroup: emptiedGroup !== undefined,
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
export class RepeatGeneration extends Command.Service<RepeatGeneration>()('@studio/site/features/results/ui/library-viewer/library-viewer/RepeatGeneration', {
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

/**
 * The command that submits the repeat of `generation`: under the request ID of the intent once it was minted, which a
 * retry reuses, else the one that mints it first.
 */
const repeatCommand = (generation: GenerationRef, { requestId }: LibraryViewerRepeat) => {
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
const IMAGES_EVENTS = {
  ConfirmedDelete: () => {
    return LibraryViewerMessage.ClickedConfirmDelete();
  },
  KeptImage: () => {
    return LibraryViewerMessage.ClickedKeepImage();
  },
  RequestedClose: () => {
    return LibraryViewerMessage.RequestedCloseViewer();
  },
  RequestedDelete: ({ generation }) => {
    return LibraryViewerMessage.ClickedDelete({
      generation,
    });
  },
  RequestedRepeat: ({ generation }) => {
    return LibraryViewerMessage.RequestedRepeat({
      generation,
    });
  },
  Showed: ({ index }) => {
    return LibraryViewerMessage.ShowedViewerImage({
      index,
    });
  },
} satisfies View.Child.EmitHandlers<typeof LibraryViewerImagesEvents.Type, typeof LibraryViewerMessage.Type>;

/**
 * The viewer of the library's images without its command layers, mounted for as long as the library page: its images
 * (`LibraryViewerImages`), which own the star and the Details sheet, and the saves they hand up, which outlive the
 * slide, the sheet and the dialog that asked for them. It repeats an image under one request ID per intent, reused on
 * a retry, and while an image's repeat runs it issues no other repeat of that image, whichever image is on screen in
 * the meantime, so an intent is paid once. It deletes the image its delete dialog was opened on, after which the
 * page's listing moves the viewer on to its neighbour; once that empties the image's group, it tells its page
 * (`EmptiedGroup`).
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
    ClickedDelete: ($, { generation }) => {
      return $.evolve({
        deletion: Option.some(generation),
        deletionProgress: IDLE,
        isDeleting: true,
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
    FailedDeleteGeneration: ($, { message }) => {
      return $.evolve({
        deletionProgress: failedFor(message),
      });
    },
    FailedRepeatGeneration: ($, { image, message }) => {
      return $.set(failedRepeat($.model, image, message));
    },
    RequestedCloseViewer: ($) => {
      return $.emit(LibraryViewerEvents.RequestedClose());
    },
    RequestedRepeat: ($, { generation }) => {
      const image = generationKey(generation);
      const repeat = repeatOf($.model.repeats, image);

      if (isBusy(repeat.submission)) {
        return $.model;
      }

      return $.set(submittedRepeat($.model, image)).run(repeatCommand(generation, repeat));
    },
    ShowedViewerImage: ($, { index }) => {
      return $.emit(
        LibraryViewerEvents.Showed({
          index,
        }),
      );
    },
    SucceededDeleteGeneration: ($, { emptiedGroup }) => {
      const deleted = $.evolve({
        deletionProgress: IDLE,
        isDeleting: false,
      });

      if (!emptiedGroup) {
        return deleted;
      }

      return deleted.emit(LibraryViewerEvents.EmptiedGroup());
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
