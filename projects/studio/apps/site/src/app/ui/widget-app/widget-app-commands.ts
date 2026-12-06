import { Duration, Effect, Option, type Schema } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { encodeSlotAttachment } from '#src/features/drafts/model/attachment-request.ts';
import { photoSavedMessage, type UploadSlot } from '#src/features/drafts/model/upload-slot.ts';
import { siteLink } from '#src/features/results/model/result-card-link.ts';
import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';

/**
 * The tool that attaches a photo the card uploaded, which only the widget may call.
 */
export const ATTACH_TOOL = 'compose_attach_image';

/**
 * Longest the host's upload of a photo may take before it counts as failed. Only the upload is bounded: once the
 * attach request is sent, the Studio saves the photo whether the widget waits or not, so the widget waits for its
 * answer as long as the card lives.
 */
const UPLOAD_TIMEOUT = Duration.seconds(90);

/**
 * What the user is told when an upload took longer than it may.
 */
const UPLOAD_TIMED_OUT = 'Uploading this photo took too long. Try again.';

/**
 * What the user is told when the Studio could not write the request that attaches the photo.
 */
const REQUEST_UNWRITABLE = 'The Studio could not save this photo. Try again.';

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
 * Fails an upload whose attach request could not be written.
 */
const requestUnwritable = (cause: Schema.SchemaError) => {
  return HostRequestFailed.make({
    cause,
    message: REQUEST_UNWRITABLE,
  });
};

/**
 * Uploads a photo to the host, has the Studio attach it to its draft's slot and, once saved, tells the model in the
 * conversation; it answers the tool result of the saved draft.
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
