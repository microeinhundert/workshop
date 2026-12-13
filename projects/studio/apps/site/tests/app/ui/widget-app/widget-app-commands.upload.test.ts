import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Function, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { uploadPhoto } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { BridgeRequest, HOSTED_FILE, recordingBridge, SAVED_RESULT } from '#tests/helpers/recording-bridge.ts';

/**
 * The draft a photo is uploaded for.
 */
const DRAFT_ID = DraftIdSchema.make('draft-7');

/**
 * The photo the user chose.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

/**
 * The slot of the person photo.
 */
const PERSON_SLOT = UploadSlotSchema.cases.Photo.make({
  role: 'person',
});

/**
 * The slot of a reference photo.
 */
const OUTFIT_SLOT = UploadSlotSchema.cases.Reference.make({
  purpose: 'Use this outfit',
  referenceKey: ReferenceKeySchema.make('outfit'),
});

describe('Uploading a photo of the draft card', () => {
  it.effect('uploads the photo and attaches the hosted file to the slot of a person photo, and says nothing to the conversation', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();

      const message = yield* uploadPhoto(bridge, {
        draftId: DRAFT_ID,
        file: PHOTO,
        slot: PERSON_SLOT,
      });

      assert.deepStrictEqual(
        message,
        WidgetAppMessage.SucceededUploadPhoto({
          result: SAVED_RESULT,
        }),
      );
      assert.deepStrictEqual(MutableRef.get(requests), [
        BridgeRequest.UploadFile({
          file: PHOTO,
        }),
        BridgeRequest.CallTool({
          call: {
            arguments: {
              draftId: DRAFT_ID,
              file: {
                downloadUrl: HOSTED_FILE.downloadUrl,
                fileId: HOSTED_FILE.fileId,
              },
              purpose: '',
              role: 'person',
            },
            name: 'compose_attach_image',
          },
        }),
      ]);
    });
  });

  it.effect('uploads the photo as the bridge prepares it for the host', () => {
    return Effect.gen(function* () {
      const prepared = new File(['jpeg'], 'photo.jpg', {
        type: 'image/jpeg',
      });

      const { bridge, requests } = recordingBridge({
        preparePhoto: Function.constant(Effect.succeed(prepared)),
      });

      yield* uploadPhoto(bridge, {
        draftId: DRAFT_ID,
        file: PHOTO,
        slot: PERSON_SLOT,
      });

      assert.deepStrictEqual(Array.filter(MutableRef.get(requests), BridgeRequest.$is('UploadFile')), [
        BridgeRequest.UploadFile({
          file: prepared,
        }),
      ]);
    });
  });

  it.effect.each([
    {
      slot: UploadSlotSchema.cases.Photo.make({
        role: 'scene',
      }),
    },
    {
      slot: PERSON_SLOT,
    },
  ])('says nothing to the conversation once a $slot.role photo is saved', ({ slot }) => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();

      yield* uploadPhoto(bridge, {
        draftId: DRAFT_ID,
        file: PHOTO,
        slot,
      });

      assert.isFalse(Array.some(MutableRef.get(requests), BridgeRequest.$is('SendMessage')));
    });
  });

  it.effect('tells the conversation once a reference photo is saved', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();

      yield* uploadPhoto(bridge, {
        draftId: DRAFT_ID,
        file: PHOTO,
        slot: OUTFIT_SLOT,
      });

      assert.deepStrictEqual(Array.filter(MutableRef.get(requests), BridgeRequest.$is('SendMessage')), [
        BridgeRequest.SendMessage({
          message: {
            images: [],
            text: `FLUX ui: action=photo_saved; draft=${DRAFT_ID}; role=reference; referenceKey=outfit`,
          },
        }),
      ]);
    });
  });

  it.effect.each([
    {
      failing: 'the host refuses the upload',
      message: 'ChatGPT could not upload this photo. Try again.',
      options: {
        uploadFile: () => {
          return Effect.fail(
            HostRequestFailed.make({
              message: 'ChatGPT could not upload this photo. Try again.',
            }),
          );
        },
      },
    },
    {
      failing: 'the tool refuses the photo',
      message: 'The photo is not a PNG.',
      options: {
        callTool: () => {
          return Effect.fail(
            HostRequestFailed.make({
              message: 'The photo is not a PNG.',
            }),
          );
        },
      },
    },
  ])('answers the failure with its reason and says nothing to the conversation when $failing', ({ message, options }) => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge(options);

      const answer = yield* uploadPhoto(bridge, {
        draftId: DRAFT_ID,
        file: PHOTO,
        slot: PERSON_SLOT,
      });

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.FailedUploadPhoto({
          message,
        }),
      );
      assert.isFalse(Array.some(MutableRef.get(requests), BridgeRequest.$is('SendMessage')));
    });
  });

  it.effect('fails an upload the host leaves unanswered after 90 seconds', () => {
    return Effect.gen(function* () {
      const { bridge } = recordingBridge({
        uploadFile: Function.constant(Effect.never),
      });

      const pending = yield* Effect.forkChild(
        uploadPhoto(bridge, {
          draftId: DRAFT_ID,
          file: PHOTO,
          slot: PERSON_SLOT,
        }),
      );

      yield* TestClock.adjust(Duration.seconds(90));

      const answer = yield* Fiber.join(pending);

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.FailedUploadPhoto({
          message: 'Uploading this photo took too long. Try again.',
        }),
      );
    });
  });

  it.effect('waits for the answer of the attach call however long it takes, then tells the conversation the photo was saved', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: () => {
          return Effect.delay(Effect.succeed(SAVED_RESULT), Duration.seconds(120));
        },
      });

      const pending = yield* Effect.forkChild(
        uploadPhoto(bridge, {
          draftId: DRAFT_ID,
          file: PHOTO,
          slot: OUTFIT_SLOT,
        }),
      );

      yield* TestClock.adjust(Duration.seconds(120));

      const answer = yield* Fiber.join(pending);

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.SucceededUploadPhoto({
          result: SAVED_RESULT,
        }),
      );
      assert.isTrue(Array.some(MutableRef.get(requests), BridgeRequest.$is('SendMessage')));
    });
  });
});
