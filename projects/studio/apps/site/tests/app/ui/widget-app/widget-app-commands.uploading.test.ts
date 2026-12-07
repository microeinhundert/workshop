import { assert, describe, it } from '@effect/vitest';
import { Array, Deferred, Duration, Effect, Option, Stream } from 'effect';
import { TestConsole } from 'effect/testing';

import { uploadingPhoto } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { HOSTED_FILE, recordingBridge, SAVED_RESULT } from '#tests/helpers/recording-bridge.ts';
import { ENDLESS_PHOTO, UNREADABLE_PHOTO } from '#tests/helpers/unread-photos.ts';

/**
 * The answer of the save of the photo.
 */
const SAVED = WidgetAppMessage.SucceededUploadPhoto({
  result: SAVED_RESULT,
});

/**
 * How long the host's upload waits on the widget's first message, the preview, before it answers anyway: a preview that
 * never comes then fails the test on its missing message rather than on Vitest's timeout.
 */
const PREVIEW_WAIT = Duration.seconds(1);

/**
 * The upload of a file for the scene of a draft, through a bridge.
 */
const uploadingScene = (bridge: McpAppsBridgePort, file: File) => {
  return uploadingPhoto(bridge, {
    draftId: DraftIdSchema.make('draft-7'),
    file,
    slot: photoSlot('scene'),
  });
};

describe('Uploading a photo of the draft card, with its preview', () => {
  it.live('answers the preview read from the chosen photo while the host uploads it, then the saved draft', () => {
    return Effect.gen(function* () {
      const answered = yield* Deferred.make<void>();

      const { bridge } = recordingBridge({
        uploadFile: () => {
          return Effect.as(Effect.timeoutOption(Deferred.await(answered), PREVIEW_WAIT), HOSTED_FILE);
        },
      });

      const photo = new File(['photo'], 'photo.png', {
        type: 'image/png',
      });

      const messages = yield* Stream.runCollect(
        Stream.tap(uploadingScene(bridge, photo), () => {
          return Deferred.succeed(answered, undefined);
        }),
      );

      assert.deepStrictEqual(messages, [
        WidgetAppMessage.LoadedPhotoPreview({
          preview: 'data:image/png;base64,cGhvdG8=',
        }),
        SAVED,
      ]);
    });
  });

  it.effect('answers the saved draft alone for a photo the browser cannot read, and warns why it shows no preview', () => {
    return Effect.gen(function* () {
      const { bridge } = recordingBridge();

      const messages = yield* Stream.runCollect(uploadingScene(bridge, UNREADABLE_PHOTO));
      const warnings = yield* TestConsole.warnLines;

      assert.deepStrictEqual(messages, [SAVED]);
      assert.deepStrictEqual(Array.head(warnings), Option.some('The Studio widget could not read the chosen photo for its preview:'));
    });
  });

  it.effect('ends with the saved draft while the photo is still being read', () => {
    return Effect.gen(function* () {
      const { bridge } = recordingBridge();

      const messages = yield* Stream.runCollect(uploadingScene(bridge, ENDLESS_PHOTO));

      assert.deepStrictEqual(messages, [SAVED]);
    });
  });
});
