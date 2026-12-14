import { HtmlFiles } from '@effect/ui/html';
import { Array, Console, Duration, Effect, Function, Option, Schema, Stream, Struct } from 'effect';

import { reportRefusedUpload, reportUnansweredUpload } from '#src/app/ui/widget-app/photo-upload-reports.ts';
import { SharedThumbnailsSchema, type ThumbnailShareSchema, WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { thumbnailShareOf } from '#src/app/ui/widget-app/widget-app-state.ts';
import { encodeSlotAttachment } from '#src/features/drafts/model/attachment-request.ts';
import { type ChosenMode, encodeModeChoice, modeChosenMessage } from '#src/features/drafts/model/mode-choice.ts';
import { photoSavedMessage, type UploadSlot, UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { siteLink } from '#src/features/results/model/result-card-link.ts';
import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { requestUnwritable } from '#src/shared/client/mcp-apps/mcp-apps-unwritable-request.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';

/**
 * The tool that attaches a photo the card uploaded, which only the widget may call.
 */
export const ATTACH_TOOL = 'compose_attach_image';

/**
 * The tool that saves the mode the user chose on the card.
 */
export const CHOOSE_MODE_TOOL = 'compose_choose_mode';

/**
 * Longest the host's upload of a photo may take before it counts as failed. The upload and the share of the thumbnails
 * (`SHARE_TIMEOUT`) are bounded: once the attach request is sent, the Studio saves the photo whether the widget waits
 * or not, so the widget waits for its answer as long as the card lives.
 */
const UPLOAD_TIMEOUT = Duration.seconds(90);

/**
 * What the user is told when an upload took longer than it may.
 */
const UPLOAD_TIMED_OUT = 'Uploading this photo took too long. Try again.';

/**
 * Longest the whole share of the thumbnails of a draft (their uploads and showing them to the model) may take before it
 * counts as failed.
 */
const SHARE_TIMEOUT = Duration.seconds(30);

/**
 * Logged when the share of the thumbnails took longer than it may.
 */
const SHARE_TIMED_OUT = 'Showing the model the images of its draft took too long.';

/**
 * Logged, with the reason, when the browser could not read the photo the user chose, whose upload goes on without a
 * preview.
 */
const PREVIEW_UNREADABLE = 'The Studio widget could not read the chosen photo for its preview:';

/**
 * Logged, with the reason, when the widget could not show the model the thumbnails of a draft.
 */
const SHARING_FAILED = 'The Studio widget could not show the model the images of its draft:';

/**
 * What the user is told when the record of shared thumbnails could not be written.
 */
const RECORD_UNWRITABLE = 'The Studio could not write the images it shows the model.';

/**
 * The thumbnails of a draft the widget shows the model.
 */
type ThumbnailShare = typeof ThumbnailShareSchema.Type;

/**
 * Decodes what the host holds as the widget's private record as the record of shared thumbnails.
 */
const decodeSharedThumbnails = Schema.decodeUnknownOption(SharedThumbnailsSchema);

/**
 * Encodes the record of shared thumbnails as the widget's private record the host holds.
 */
const encodeSharedThumbnails = Schema.encodeEffect(SharedThumbnailsSchema);

/**
 * Whether two records of shared thumbnails name the same draft, roles and byte lengths.
 */
const isSameRecord = Schema.toEquivalence(SharedThumbnailsSchema);

/**
 * A generation mode the user chose, and the draft it is saved to.
 */
export interface ModeChoice {
  readonly draftId: DraftId;
  readonly mode: ChosenMode;
}

/**
 * A photo the user chose, and the draft and slot it goes to.
 */
export interface PhotoUpload {
  readonly draftId: DraftId;
  readonly file: File;
  readonly slot: UploadSlot;
}

/**
 * Asks the MCP Apps host to open a URL in the user's browser, refusing any URL that is not an https URL on the origin
 * the widget was served with, without userinfo (`siteLink`) and asking for its parsed `href`: the one place the widget
 * opens a link.
 */
export const openSiteLink = (bridge: McpAppsBridgePort, origin: string, url: string) => {
  return Option.match(siteLink(origin, url), {
    onNone: Function.constant(Effect.void),
    onSome: bridge.openLink,
  });
};

/**
 * Fails an upload that took longer than it may.
 */
const uploadTimedOut = () => {
  return Effect.fail(
    HostRequestFailed.make({
      message: UPLOAD_TIMED_OUT,
    }),
  );
};

/**
 * Fails a share of thumbnails that took longer than it may.
 */
const shareTimedOut = () => {
  return Effect.fail(
    HostRequestFailed.make({
      message: SHARE_TIMED_OUT,
    }),
  );
};

/**
 * The record of the thumbnails a share holds: their draft, and the role and byte length of each.
 */
const recordOf = ({ draftId, thumbnails }: ThumbnailShare) => {
  return SharedThumbnailsSchema.make({
    draftId,
    thumbnails: Array.map(thumbnails, ({ data, role }) => {
      return {
        bytes: data.byteLength,
        role,
      };
    }),
  });
};

/**
 * Uploads a thumbnail to the host as the JPEG file of its role (`flux-scene.jpg`).
 */
const uploadThumbnail = (bridge: McpAppsBridgePort) => {
  return ({ data, mime, role }: ThumbnailShare['thumbnails'][number]) => {
    return bridge.uploadFile(
      new File([Uint8Array.from(data)], `flux-${role}.jpg`, {
        type: mime,
      }),
    );
  };
};

/**
 * Tells the model what the shared images are: the draft and the roles they show, in the order of their IDs.
 */
const sharedText = ({ draftId, thumbnails }: ThumbnailShare) => {
  const roles = Array.map(thumbnails, ({ role }) => {
    return role;
  });

  return `FLUX Person Compose Studio draft ${draftId}: the images are its saved references, in this order: ${Array.join(roles, ', ')}.`;
};

/**
 * Shows the model the thumbnails of a draft, unless the host's widget state records them as shown already: it uploads
 * each, scene first, then sets their IDs, their text and the record of what was shared as the widget state. A failure
 * of the host, or a share that takes longer than `SHARE_TIMEOUT`, is logged and ends the sharing; it never fails the
 * caller.
 */
export const shareThumbnails = Effect.fnUntraced(
  function* (bridge: McpAppsBridgePort, share: ThumbnailShare) {
    const record = recordOf(share);
    const shared = yield* bridge.sharedImages;

    const isShared = Option.exists(shared, ({ privateContent }) => {
      return Option.exists(decodeSharedThumbnails(privateContent), (recorded) => {
        return isSameRecord(recorded, record);
      });
    });

    if (isShared) {
      return;
    }

    const hosted = yield* Effect.forEach(share.thumbnails, uploadThumbnail(bridge), {
      concurrency: 1,
    });

    const privateContent = yield* Effect.mapError(encodeSharedThumbnails(record), (cause) => {
      return HostRequestFailed.make({
        cause,
        message: RECORD_UNWRITABLE,
      });
    });

    yield* bridge.showImages({
      imageIds: Array.map(hosted, ({ fileId }) => {
        return fileId;
      }),
      modelContent: sharedText(share),
      privateContent,
    });
  },
  Effect.timeoutOrElse({
    duration: SHARE_TIMEOUT,
    orElse: shareTimedOut,
  }),
  Effect.catchTag('HostRequestFailed', ({ cause, message }) => {
    return Console.warn(SHARING_FAILED, message, cause);
  }),
);

/**
 * Shows the model the thumbnails of the draft a tool result answers, when its draft card says they are for the model.
 */
const shareSavedThumbnails = (bridge: McpAppsBridgePort, result: typeof ToolResultSchema.Type) => {
  return Option.match(thumbnailShareOf(result), {
    onNone: Function.constant(Effect.void),
    onSome: (share) => {
      return shareThumbnails(bridge, share);
    },
  });
};

/**
 * Tells the model in the conversation that a reference photo it asked for is saved, which resumes its work. The scene
 * and the person need no message: the card that saved one asks for the next photo or the mode itself.
 */
const announceSavedPhoto = (bridge: McpAppsBridgePort, draftId: DraftId, slot: UploadSlot) => {
  if (UploadSlotSchema.guards.Photo(slot)) {
    return Effect.void;
  }

  return bridge.sendMessage({
    images: [],
    text: photoSavedMessage(draftId, slot),
  });
};

/**
 * Prepares a photo the user chose for the host (`preparePhoto`) and uploads it, reporting a refused or unanswered
 * upload (`PhotoUploadFailed`); it answers the hosted file.
 */
const hostPhoto = Effect.fnUntraced(function* (bridge: McpAppsBridgePort, chosen: File) {
  const sent = yield* bridge.preparePhoto(chosen);

  return yield* bridge.uploadFile(sent).pipe(
    Effect.tapError(reportRefusedUpload(chosen, sent)),
    Effect.timeoutOrElse({
      duration: UPLOAD_TIMEOUT,
      orElse: () => {
        return Effect.andThen(reportUnansweredUpload(chosen, sent), uploadTimedOut());
      },
    }),
  );
});

/**
 * Uploads a photo to the host (`hostPhoto`), has the Studio attach it to its draft's slot and, once saved, shows the
 * model the saved draft's thumbnails and, for a reference photo, tells it in the conversation; it answers the tool
 * result of the saved draft.
 */
const savePhoto = Effect.fnUntraced(function* (bridge: McpAppsBridgePort, { draftId, file, slot }: PhotoUpload) {
  const hosted = yield* hostPhoto(bridge, file);

  const request = encodeSlotAttachment(draftId, slot, hosted);

  const result = yield* bridge.callTool({
    arguments: yield* Effect.mapError(request, requestUnwritable),
    name: ATTACH_TOOL,
  });

  yield* shareSavedThumbnails(bridge, result);
  yield* announceSavedPhoto(bridge, draftId, slot);

  return result;
});

/**
 * Uploads a photo the user chose and saves it in its draft's slot (`savePhoto`). It answers the saved draft's tool
 * result, or the reason the upload failed, which the card shows.
 */
export const uploadPhoto = Effect.fnUntraced(
  function* (bridge: McpAppsBridgePort, upload: PhotoUpload) {
    const result = yield* savePhoto(bridge, upload);

    return WidgetAppMessage.SucceededUploadPhoto({
      result,
    });
  },
  Effect.catchTag('HostRequestFailed', ({ message }) => {
    return Effect.succeed(
      WidgetAppMessage.FailedUploadPhoto({
        message,
      }),
    );
  }),
);

/**
 * The images of a tool result's draft: the thumbnails of its scene and person, none for a result without a draft card.
 */
const referenceImagesOf = (result: typeof ToolResultSchema.Type) => {
  return Option.match(thumbnailShareOf(result), {
    onNone: Function.constant([]),
    onSome: Struct.get('thumbnails'),
  });
};

/**
 * Has the Studio save the mode the user chose for a draft and, once saved, shows the model the draft's thumbnails and
 * asks for the image in the conversation, with one message that carries the scene and the person; it answers the tool
 * result of the saved draft.
 */
const saveMode = Effect.fnUntraced(function* (bridge: McpAppsBridgePort, { draftId, mode }: ModeChoice) {
  const result = yield* bridge.callTool({
    arguments: yield* Effect.mapError(encodeModeChoice(draftId, mode), requestUnwritable),
    name: CHOOSE_MODE_TOOL,
  });

  yield* shareSavedThumbnails(bridge, result);
  yield* bridge.sendMessage({
    images: referenceImagesOf(result),
    text: modeChosenMessage(draftId, mode),
  });

  return result;
});

/**
 * Saves the mode the user chose and starts the composition (`saveMode`). It answers the saved draft's tool result, or
 * the reason the mode was not saved, which the card shows.
 */
export const chooseMode = Effect.fnUntraced(
  function* (bridge: McpAppsBridgePort, choice: ModeChoice) {
    const result = yield* saveMode(bridge, choice);

    return WidgetAppMessage.SucceededChooseMode({
      result,
    });
  },
  Effect.catchTag('HostRequestFailed', ({ message }) => {
    return Effect.succeed(
      WidgetAppMessage.FailedChooseMode({
        message,
      }),
    );
  }),
);

/**
 * The message that the card shows the photo the user chose, once read from the file (`HtmlFiles.readAsDataUrl`, which
 * stops reading when interrupted); for a photo the browser cannot read, nothing but a warning, and the upload goes on
 * without a preview.
 */
const previewOfChosen = (file: File) => {
  return Stream.fromEffect(HtmlFiles.readAsDataUrl(file)).pipe(
    Stream.map((preview) => {
      return WidgetAppMessage.LoadedPhotoPreview({
        preview,
      });
    }),
    Stream.catchTag('FileReadError', ({ cause }) => {
      return Stream.fromEffectDrain(Console.warn(PREVIEW_UNREADABLE, cause));
    }),
  );
};

/**
 * Uploads a photo the user chose and saves it in its draft's slot (`uploadPhoto`) while it reads the photo for the
 * preview the card shows meanwhile (`previewOfChosen`): it answers the preview once read, and the saved draft's tool
 * result or the reason the upload failed, each as it comes. The upload's answer ends the run, interrupting a read still
 * going, so a preview never outlives its save and lands on the next one.
 */
export const uploadingPhoto = (bridge: McpAppsBridgePort, upload: PhotoUpload) => {
  return Stream.merge(previewOfChosen(upload.file), Stream.fromEffect(uploadPhoto(bridge, upload)), {
    haltStrategy: 'right',
  });
};
