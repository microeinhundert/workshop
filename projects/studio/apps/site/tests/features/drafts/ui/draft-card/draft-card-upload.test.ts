// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { DraftCardUpload } from '#src/features/drafts/ui/draft-card/draft-card-upload.ts';
import { SCENE_SLOT } from '#tests/helpers/draft-cards.ts';

/**
 * The upload control of a card that asks for the scene photo, as a page draws it, with the given upload status.
 */
const renderedUpload = (status: typeof UploadStatusSchema.Type) => {
  return renderedSendingView((h, sent) => {
    return h.div.children(
      ...DraftCardUpload(h, {
        onChooseFiles: () => {
          return sent('choose-files');
        },
        props: {
          canUpload: true,
          slot: SCENE_SLOT,
          status,
        },
      }),
    );
  });
};

/**
 * The file input inside a rendered control.
 */
const fileInputOf = (container: Element) => {
  return container.querySelector('input[type="file"]');
};

layer(TestHost.layer())('Draft card upload control', (it) => {
  it.effect('disables the file input while the chosen photo is saving, and says so', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(UploadStatusSchema.cases.Saving.make({}));

      assert.isTrue(fileInputOf(container)?.hasAttribute('disabled'));
      assert.include(container.querySelector('[role="status"]')?.textContent, 'Uploading and saving your photo');
    });
  });

  it.effect('keeps the file input enabled after a failed upload, so the user can choose again, and shows the reason', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(
        UploadStatusSchema.cases.Failed.make({
          message: 'The photo is not a PNG.',
        }),
      );

      assert.isFalse(fileInputOf(container)?.hasAttribute('disabled'));
      assert.strictEqual(container.querySelector('[role="alert"]')?.textContent, 'The photo is not a PNG.');
    });
  });

  it.effect('keeps the file input enabled and says nothing before a photo is chosen', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(UploadStatusSchema.cases.Idle.make({}));

      assert.isFalse(fileInputOf(container)?.hasAttribute('disabled'));
      assert.isNull(container.querySelector('[role]'));
    });
  });
});
