import { Array, Console, Duration, Effect, Option, Schema } from 'effect';

import { SharedThumbnailsSchema, type ThumbnailShareSchema, WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { thumbnailShareOf } from '#src/app/ui/widget-app/widget-app-state.ts';
import { encodeSlotAttachment } from '#src/features/drafts/model/attachment-request.ts';
import { photoSavedMessage, type UploadSlot } from '#src/features/drafts/model/upload-slot.ts';
import { siteLink } from '#src/features/results/model/result-card-link.ts';
import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';

/**
 * The tool that attaches a photo the card uploaded, which only the widget may call.
 */
export const ATTACH_TOOL = 'compose_attach_image';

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
 * What the user is told when the Studio could not write the request that attaches the photo.
 */
const REQUEST_UNWRITABLE = 'The Studio could not save this photo. Try again.';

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
 * A photo the user chose, and the draft and slot it goes to.
 */
export interface PhotoUpload {
  readonly draftId: DraftId;
  readonly file: File;
  readonly slot: UploadSlot;
}

/**
 * Asks the MCP Apps host to open a URL in the user's browser, refusing any URL that is not an https URL on the origin
 * the widget was served with, without userinfo (`siteLink`) and asking for its parsed `href`: the one place the widget opens a link.
 */
export const openSiteLink = (bridge: McpAppsBridgePort, origin: string, url: string) => {
  return Option.match(siteLink(origin, url), {
    onNone: () => {
      return Effect.void;
    },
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
 * Fails an upload whose attach request could not be written.
 */
const requestUnwritable = (cause: Schema.SchemaError) => {
  return HostRequestFailed.make({
    cause,
    message: REQUEST_UNWRITABLE,
  });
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
 * of the host, or a share that takes longer than `SHARE_TIMEOUT`, is logged and ends the sharing; it never fails the caller.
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
    onNone: () => {
      return Effect.void;
    },
    onSome: (share) => {
      return shareThumbnails(bridge, share);
    },
  });
};

/**
 * Uploads a photo to the host, has the Studio attach it to its draft's slot and, once saved, shows the model the saved draft's
 * thumbnails and tells it in the conversation; it answers the tool result of the saved draft.
 */
const savePhoto = Effect.fnUntraced(function* (bridge: McpAppsBridgePort, { draftId, file, slot }: PhotoUpload) {
  const hosted = yield* bridge.uploadFile(file).pipe(
    Effect.timeoutOrElse({
      duration: UPLOAD_TIMEOUT,
      orElse: uploadTimedOut,
    }),
  );

  const request = encodeSlotAttachment(draftId, slot, hosted);

  const result = yield* bridge.callTool({
    arguments: yield* Effect.mapError(request, requestUnwritable),
    name: ATTACH_TOOL,
  });

  yield* shareSavedThumbnails(bridge, result);
  yield* bridge.sendMessage(photoSavedMessage(draftId, slot));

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
