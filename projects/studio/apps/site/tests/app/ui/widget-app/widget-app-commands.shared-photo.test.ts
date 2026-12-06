import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, MutableRef } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { uploadPhoto } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { ATTACHED_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { BridgeRequest, HOSTED_FILE, recordingBridge } from '#tests/helpers/recording-bridge.ts';

/**
 * The photo the user chose.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

/**
 * The slot of a reference photo, whose save the conversation is told.
 */
const OUTFIT_SLOT = UploadSlotSchema.cases.Reference.make({
  purpose: 'Use this outfit',
  referenceKey: ReferenceKeySchema.make('outfit'),
});

describe('Sharing the thumbnails of a saved photo', () => {
  it.effect('shows the model the thumbnails of the saved draft before it tells the conversation the photo was saved', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: () => {
          return Effect.orDie(toolResultOf(ATTACHED_DRAFT_CARD));
        },
      });

      yield* uploadPhoto(bridge, {
        draftId: ATTACHED_DRAFT_CARD.id,
        file: PHOTO,
        slot: OUTFIT_SLOT,
      });

      assert.deepStrictEqual(
        Array.map(MutableRef.get(requests), (request) => {
          return request._tag;
        }),
        ['UploadFile', 'CallTool', 'UploadFile', 'UploadFile', 'ShowImages', 'SendMessage'],
      );
    });
  });

  it.effect('tells the conversation the photo was saved although the thumbnails could not be shared', () => {
    return Effect.gen(function* () {
      const uploads = MutableRef.make(0);

      const { bridge, requests } = recordingBridge({
        callTool: () => {
          return Effect.orDie(toolResultOf(ATTACHED_DRAFT_CARD));
        },
        uploadFile: () => {
          if (MutableRef.incrementAndGet(uploads) === 1) {
            return Effect.succeed(HOSTED_FILE);
          }

          return Effect.fail(
            HostRequestFailed.make({
              message: 'ChatGPT could not upload this photo. Try again.',
            }),
          );
        },
      });

      yield* uploadPhoto(bridge, {
        draftId: ATTACHED_DRAFT_CARD.id,
        file: PHOTO,
        slot: OUTFIT_SLOT,
      });

      assert.isTrue(Array.some(MutableRef.get(requests), BridgeRequest.$is('SendMessage')));
      const warned = yield* TestConsole.warnLines;

      assert.deepStrictEqual(warned, ['The Studio widget could not show the model the images of its draft:', 'ChatGPT could not upload this photo. Try again.', undefined]);
    });
  });

  it.effect('ends a share the host never settles after 30 seconds and still tells the conversation the photo was saved', () => {
    return Effect.gen(function* () {
      const uploads = MutableRef.make(0);

      const { bridge, requests } = recordingBridge({
        callTool: () => {
          return Effect.orDie(toolResultOf(ATTACHED_DRAFT_CARD));
        },
        uploadFile: () => {
          if (MutableRef.incrementAndGet(uploads) === 1) {
            return Effect.succeed(HOSTED_FILE);
          }

          return Effect.never;
        },
      });

      const pending = yield* Effect.forkChild(
        uploadPhoto(bridge, {
          draftId: ATTACHED_DRAFT_CARD.id,
          file: PHOTO,
          slot: OUTFIT_SLOT,
        }),
      );

      yield* TestClock.adjust(Duration.seconds(30));
      yield* Fiber.join(pending);

      assert.isTrue(Array.some(MutableRef.get(requests), BridgeRequest.$is('SendMessage')));
      const warned = yield* TestConsole.warnLines;

      assert.deepStrictEqual(warned, ['The Studio widget could not show the model the images of its draft:', 'Showing the model the images of its draft took too long.', undefined]);
    });
  });
});
