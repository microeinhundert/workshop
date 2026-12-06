import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Option, Result } from 'effect';
import { TestConsole } from 'effect/testing';

import { shareThumbnails } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { ThumbnailShareSchema } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { SharedImagesSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { HostFileIdSchema } from '#src/shared/model/host-file-id.ts';
import { ATTACHED_DRAFT_CARD } from '#tests/helpers/draft-cards.ts';
import { BridgeRequest, HOSTED_FILE, recordingBridge } from '#tests/helpers/recording-bridge.ts';

/**
 * The thumbnails of a draft with a scene and a person, as its card carries them.
 */
const SHARE = ThumbnailShareSchema.make({
  draftId: ATTACHED_DRAFT_CARD.id,
  thumbnails: [
    {
      data: Uint8Array.of(1, 2, 3),
      mime: 'image/jpeg',
      role: 'scene',
    },
    {
      data: Uint8Array.of(4, 5),
      mime: 'image/jpeg',
      role: 'person',
    },
  ],
});

/**
 * The record of what the widget shared of the draft with a scene and a person.
 */
const SHARED_RECORD = {
  draftId: ATTACHED_DRAFT_CARD.id,
  thumbnails: [
    {
      bytes: 3,
      role: 'scene',
    },
    {
      bytes: 2,
      role: 'person',
    },
  ],
};

/**
 * The files a widget uploaded through the bridge, in order.
 */
const uploadedFiles = (requests: MutableRef.MutableRef<readonly BridgeRequest[]>) => {
  return Array.filterMap(MutableRef.get(requests), (request) => {
    if (!BridgeRequest.$is('UploadFile')(request)) {
      return Result.failVoid;
    }

    return Result.succeed(request.file);
  });
};

/**
 * The images a widget showed the model through the bridge, in order.
 */
const shownImages = (requests: MutableRef.MutableRef<readonly BridgeRequest[]>) => {
  return Array.filterMap(MutableRef.get(requests), (request) => {
    if (!BridgeRequest.$is('ShowImages')(request)) {
      return Result.failVoid;
    }

    return Result.succeed(request.images);
  });
};

/**
 * The widget state a host that holds the record of the shared draft has.
 */
const HOLDING_RECORD = Option.some(
  SharedImagesSchema.make({
    imageIds: [HOSTED_FILE.fileId],
    modelContent: 'shared',
    privateContent: SHARED_RECORD,
  }),
);

describe('Sharing the thumbnails of a draft card with the model', () => {
  it.effect('uploads each thumbnail as a JPEG file named for its role, scene first, and shows the model their IDs and what they are', () => {
    return Effect.gen(function* () {
      const uploads = MutableRef.make(0);

      const { bridge, requests } = recordingBridge({
        uploadFile: () => {
          const fileId = HostFileIdSchema.make(`file-${MutableRef.incrementAndGet(uploads)}`);

          return Effect.succeed({
            ...HOSTED_FILE,
            fileId,
          });
        },
      });

      yield* shareThumbnails(bridge, SHARE);

      assert.deepStrictEqual(
        Array.map(uploadedFiles(requests), ({ name, size, type }) => {
          return [name, type, size];
        }),
        [
          ['flux-scene.jpg', 'image/jpeg', 3],
          ['flux-person.jpg', 'image/jpeg', 2],
        ],
      );

      assert.deepStrictEqual(shownImages(requests), [
        {
          imageIds: [HostFileIdSchema.make('file-1'), HostFileIdSchema.make('file-2')],
          modelContent: `FLUX Person Compose Studio draft ${ATTACHED_DRAFT_CARD.id}: the images are its saved references, in this order: scene, person.`,
          privateContent: SHARED_RECORD,
        },
      ]);
    });
  });

  it.effect('names only the roles that have a thumbnail', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();

      yield* shareThumbnails(bridge, {
        ...SHARE,
        thumbnails: Array.drop(SHARE.thumbnails, 1),
      });

      assert.deepStrictEqual(
        Array.map(shownImages(requests), ({ modelContent }) => {
          return modelContent;
        }),
        [`FLUX Person Compose Studio draft ${ATTACHED_DRAFT_CARD.id}: the images are its saved references, in this order: person.`],
      );
    });
  });

  it.effect('uploads and shows nothing again when the widget state records these thumbnails as shared', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        sharedImages: HOLDING_RECORD,
      });

      yield* shareThumbnails(bridge, SHARE);

      assert.deepStrictEqual(MutableRef.get(requests), []);
    });
  });

  it.effect('shares thumbnails whose bytes differ from the recorded ones', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        sharedImages: HOLDING_RECORD,
      });

      yield* shareThumbnails(bridge, {
        ...SHARE,
        thumbnails: [
          {
            data: Uint8Array.of(1, 2),
            mime: 'image/jpeg',
            role: 'scene',
          },
        ],
      });

      assert.strictEqual(shownImages(requests).length, 1);
    });
  });

  it.effect('shows the model nothing and goes on when the host refuses an upload', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        uploadFile: () => {
          return Effect.fail(
            HostRequestFailed.make({
              message: 'ChatGPT could not upload this photo. Try again.',
            }),
          );
        },
      });

      yield* shareThumbnails(bridge, SHARE);

      assert.deepStrictEqual(shownImages(requests), []);
      const warned = yield* TestConsole.warnLines;

      assert.deepStrictEqual(warned, ['The Studio widget could not show the model the images of its draft:', 'ChatGPT could not upload this photo. Try again.', undefined]);
    });
  });
});
