// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/views';
import { Effect } from 'effect';

import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { slowedSave, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { DraftCardStatus } from '#src/features/drafts/ui/draft-card/draft-card-status.ts';
import { savingMode, savingPhoto } from '#tests/helpers/card-saves.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';

/**
 * The status of a card, as a page draws it, with the given save status.
 */
const renderedStatus = (upload: typeof UploadStatusSchema.Type) => {
  return renderedSendingView((h) => {
    return h.div.children(
      ...DraftCardStatus(h, {
        props: {
          upload,
        },
      }),
    );
  });
};

layer(TestHost.layer())('Draft card status', (it) => {
  it.effect('says the photo is uploading and saving while a photo saves', () => {
    return Effect.gen(function* () {
      const container = yield* renderedStatus(savingPhoto(photoSlot('scene')));

      assert.strictEqual(container.querySelector('[role="status"]')?.textContent, 'Uploading and saving your photo…');
    });
  });

  it.effect('says the composition starts while a mode saves', () => {
    return Effect.gen(function* () {
      const container = yield* renderedStatus(savingMode(SURPRISE_ME_MODE));

      assert.strictEqual(container.querySelector('[role="status"]')?.textContent, 'Saving your choice and starting the composition…');
    });
  });

  it.effect('says the save is taking longer than usual, beside what it saves, once a save is slow', () => {
    return Effect.gen(function* () {
      const container = yield* renderedStatus(slowedSave(savingPhoto(photoSlot('scene'))));

      assert.deepStrictEqual(
        Array.from(container.querySelectorAll('[role="status"]'), ({ textContent }) => {
          return textContent;
        }),
        ['Uploading and saving your photo…', 'Still saving. This is taking longer than usual, so keep this card open.'],
      );
    });
  });

  it.effect('shows the reason of a failed save as an alert', () => {
    return Effect.gen(function* () {
      const container = yield* renderedStatus(
        UploadStatusSchema.cases.Failed.make({
          message: 'The photo is not a PNG.',
        }),
      );

      assert.strictEqual(container.querySelector('[role="alert"]')?.textContent, 'The photo is not a PNG.');
    });
  });

  it.effect('says nothing before a choice', () => {
    return Effect.gen(function* () {
      const container = yield* renderedStatus(UploadStatusSchema.cases.Idle.make({}));

      assert.isNull(container.querySelector('[role]'));
    });
  });
});
