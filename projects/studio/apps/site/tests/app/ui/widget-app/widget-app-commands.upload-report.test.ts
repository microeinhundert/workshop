import { assert, layer } from '@effect/vitest';
import { Array, Cause, Duration, Effect, ErrorReporter, Fiber, Function, MutableRef, Option, pipe, Predicate } from 'effect';
import { TestClock } from 'effect/testing';

import { uploadPhoto } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { recordingBridge } from '#tests/helpers/recording-bridge.ts';
import { defectRecording, type ReportedCauses, ReportedDefects } from '#tests/helpers/reported-defects.ts';

/**
 * The draft a photo is uploaded for.
 */
const DRAFT_ID = DraftIdSchema.make('draft-7');

/**
 * The photo the user chose: a HEIC from the gallery.
 */
const GALLERY_PHOTO = new File(['heic-photo'], 'IMG_0001.HEIC', {
  type: 'image/heic',
});

/**
 * The photo the widget prepared from it for the host.
 */
const PREPARED_PHOTO = new File(['jpeg'], 'IMG_0001.jpg', {
  type: 'image/jpeg',
});

/**
 * The upload of the gallery photo as the person photo.
 */
const UPLOAD = {
  draftId: DRAFT_ID,
  file: GALLERY_PHOTO,
  slot: UploadSlotSchema.cases.Photo.make({
    role: 'person',
  }),
};

/**
 * The host's refusal of an upload, caused by an error of the host's own.
 */
const refusedUpload = () => {
  return Effect.fail(
    HostRequestFailed.make({
      cause: new TypeError('Load failed'),
      message: 'ChatGPT could not upload this photo. Try again.',
    }),
  );
};

/**
 * The names and attributes of the errors the reporter was handed.
 */
const reportedFailures = (reported: ReportedCauses) => {
  return Array.flatMap(MutableRef.get(reported), (cause) => {
    return pipe(
      Cause.findErrorOption(cause),
      Option.filter(Predicate.isError),
      Option.match({
        onNone: Function.constant([]),
        onSome: (failure) => {
          return [
            {
              attributes: ErrorReporter.getAttributes(failure),
              name: failure.name,
            },
          ];
        },
      }),
    );
  });
};

layer(defectRecording, {
  buildPerTest: true,
})('Reporting a refused photo upload of the draft card', (it) => {
  it.effect('reports a refused upload with the host error and the type and size of the chosen and the sent photo', () => {
    return Effect.gen(function* () {
      const reportedDefects = yield* ReportedDefects;

      const { bridge } = recordingBridge({
        preparePhoto: Function.constant(Effect.succeed(PREPARED_PHOTO)),
        uploadFile: refusedUpload,
      });

      yield* uploadPhoto(bridge, UPLOAD);

      assert.deepStrictEqual(reportedFailures(reportedDefects), [
        {
          attributes: {
            chosenSize: GALLERY_PHOTO.size,
            chosenType: 'image/heic',
            hostError: 'TypeError',
            sentSize: PREPARED_PHOTO.size,
            sentType: 'image/jpeg',
          },
          name: 'PhotoUploadFailed',
        },
      ]);
    });
  });

  it.effect('reports a host refusal without a cause as one without a host error', () => {
    return Effect.gen(function* () {
      const reportedDefects = yield* ReportedDefects;

      const { bridge } = recordingBridge({
        uploadFile: () => {
          return Effect.fail(
            HostRequestFailed.make({
              message: 'This ChatGPT app cannot upload files.',
            }),
          );
        },
      });

      yield* uploadPhoto(bridge, UPLOAD);

      assert.deepStrictEqual(
        Array.map(reportedFailures(reportedDefects), ({ attributes }) => {
          return attributes.hostError;
        }),
        ['None'],
      );
    });
  });

  it.effect('reports an upload the host leaves unanswered', () => {
    return Effect.gen(function* () {
      const reportedDefects = yield* ReportedDefects;

      const { bridge } = recordingBridge({
        uploadFile: Function.constant(Effect.never),
      });

      const pending = yield* Effect.forkChild(uploadPhoto(bridge, UPLOAD));

      yield* TestClock.adjust(Duration.seconds(90));
      yield* Fiber.join(pending);

      assert.deepStrictEqual(
        Array.map(reportedFailures(reportedDefects), ({ attributes }) => {
          return attributes.hostError;
        }),
        ['UploadTimedOut'],
      );
    });
  });

  it.effect('shows the user the host refusal message', () => {
    return Effect.gen(function* () {
      const { bridge } = recordingBridge({
        uploadFile: refusedUpload,
      });

      const answer = yield* uploadPhoto(bridge, UPLOAD);

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.FailedUploadPhoto({
          message: 'ChatGPT could not upload this photo. Try again.',
        }),
      );
    });
  });

  it.effect('reports nothing when the host uploads the photo and the tool refuses it', () => {
    return Effect.gen(function* () {
      const reportedDefects = yield* ReportedDefects;

      const { bridge } = recordingBridge({
        callTool: () => {
          return Effect.fail(
            HostRequestFailed.make({
              message: 'The photo is not a PNG.',
            }),
          );
        },
      });

      yield* uploadPhoto(bridge, UPLOAD);

      assert.deepStrictEqual(reportedFailures(reportedDefects), []);
    });
  });
});
