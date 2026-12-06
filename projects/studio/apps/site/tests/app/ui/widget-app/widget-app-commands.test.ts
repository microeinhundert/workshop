import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Fiber, MutableRef, pipe, Result, String } from 'effect';
import { TestClock } from 'effect/testing';

import { openSiteLink, uploadPhoto } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { HOSTED_FILE, recordingBridge, SAVED_RESULT } from '#tests/helpers/recording-bridge.ts';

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
 * Asks to open each URL in order against a bridge that records the links it is asked to open, and answers them.
 */
const openedFor = Effect.fnUntraced(function* (origin: string, urls: readonly string[]) {
  const { bridge, requests } = recordingBridge();

  yield* Effect.forEach(
    urls,
    (url) => {
      return openSiteLink(bridge, origin, url);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.filterMap(MutableRef.get(requests), (request) => {
    return request._tag === 'OpenLink' ? Result.succeed(request.url) : Result.failVoid;
  });
});

describe('Opening a widget link', () => {
  it.effect('asks the host to open the parsed href of a link on the Studio origin', () => {
    return Effect.gen(function* () {
      const opened = yield* openedFor(STUDIO_ORIGIN, [`${STUDIO_ORIGIN}/results/../download/draft-1/request-1`]);

      assert.deepStrictEqual(opened, [`${STUDIO_ORIGIN}/download/draft-1/request-1`]);
    });
  });

  it.effect('opens a link on the configured origin and none on the Studio origin the widget was not served with', () => {
    return Effect.gen(function* () {
      const opened = yield* openedFor('https://studio.example.org', ['https://studio.example.org/download/draft-1/request-1', `${STUDIO_ORIGIN}/download/draft-1/request-1`]);

      assert.deepStrictEqual(opened, ['https://studio.example.org/download/draft-1/request-1']);
    });
  });

  it.effect('opens no link on another origin, over plain http, with userinfo or that is no URL', () => {
    return Effect.gen(function* () {
      const opened = yield* openedFor(STUDIO_ORIGIN, ['https://evil.example/results', pipe(STUDIO_ORIGIN, String.replace('https://', 'http://')), pipe(STUDIO_ORIGIN, String.replace('https://', 'https://user:secret@')), 'file:///etc/passwd', 'not a url']);

      assert.deepStrictEqual(opened, []);
    });
  });
});

describe('Uploading a photo of the draft card', () => {
  it.effect('uploads the photo, attaches the hosted file to the slot, then tells the conversation it was saved', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();

      const message = yield* uploadPhoto(bridge, {
        draftId: DRAFT_ID,
        file: PHOTO,
        slot: PERSON_SLOT,
      });

      assert.deepStrictEqual(message, WidgetAppMessage.SucceededUploadPhoto({ result: SAVED_RESULT }));
      assert.deepStrictEqual(MutableRef.get(requests), [
        {
          _tag: 'UploadFile',
          file: PHOTO,
        },
        {
          _tag: 'CallTool',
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
        },
        {
          _tag: 'SendMessage',
          text: `FLUX ui: action=photo_saved; draft=${DRAFT_ID}; role=person`,
        },
      ]);
    });
  });

  it.effect.each([
    {
      failing: 'the host refuses the upload',
      message: 'ChatGPT could not upload this photo. Try again.',
      options: {
        uploadFile: () => {
          return Effect.fail(HostRequestFailed.make({ message: 'ChatGPT could not upload this photo. Try again.' }));
        },
      },
    },
    {
      failing: 'the tool refuses the photo',
      message: 'The photo is not a PNG.',
      options: {
        callTool: () => {
          return Effect.fail(HostRequestFailed.make({ message: 'The photo is not a PNG.' }));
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

      assert.deepStrictEqual(answer, WidgetAppMessage.FailedUploadPhoto({ message }));
      assert.isFalse(Array.some(MutableRef.get(requests), (request) => request._tag === 'SendMessage'));
    });
  });

  it.effect('fails an upload the host leaves unanswered after 90 seconds', () => {
    return Effect.gen(function* () {
      const { bridge } = recordingBridge({
        uploadFile: () => {
          return Effect.never;
        },
      });

      const pending = yield* Effect.forkChild(
        uploadPhoto(bridge, {
          draftId: DRAFT_ID,
          file: PHOTO,
          slot: PERSON_SLOT,
        }),
      );

      yield* TestClock.adjust('90 seconds');

      assert.deepStrictEqual(yield* Fiber.join(pending), WidgetAppMessage.FailedUploadPhoto({ message: 'Saving this photo took too long. Try again.' }));
    });
  });
});
