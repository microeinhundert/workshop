// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import type { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { DraftCardUpload } from '#src/features/drafts/ui/draft-card/draft-card-upload.ts';
import { savingPhoto } from '#tests/helpers/card-saves.ts';
import { ASKING_DRAFT_CARD, EMPTY_DRAFT_CARD, OUTFIT_SLOT, REFERENCE_DRAFT_CARD } from '#tests/helpers/draft-cards.ts';

/**
 * What the card says when the host offers no file upload.
 */
const UNAVAILABLE = 'This ChatGPT app cannot upload files, so photos cannot be added from this card.';

/**
 * The upload of a card, as a page draws it, for a host that can upload or not and with the given save status.
 */
const renderedUpload = (card: typeof DraftCardSchema.Type, canUpload: boolean, status: typeof UploadStatusSchema.Type = UploadStatusSchema.cases.Idle.make({})) => {
  return renderedSendingView((h, sent) => {
    return h.div.children(
      ...DraftCardUpload(h, {
        onChooseFiles: () => {
          return sent('choose-files');
        },
        props: {
          canUpload,
          card,
          upload: status,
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
  it.effect('draws the button of the requested reference photo around an enabled file input', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(REFERENCE_DRAFT_CARD, true);

      assert.include(container.querySelector('label')?.textContent, 'Upload the reference photo: Use this outfit');
      assert.isFalse(fileInputOf(container)?.hasAttribute('disabled'));
      assert.strictEqual(fileInputOf(container)?.getAttribute('aria-label'), 'Upload the reference photo: Use this outfit');
    });
  });

  it.effect('disables the file input while a save is under way', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(REFERENCE_DRAFT_CARD, true, savingPhoto(OUTFIT_SLOT));

      assert.isTrue(fileInputOf(container)?.hasAttribute('disabled'));
    });
  });

  it.effect('says photos cannot be added when the host cannot upload and the card takes photos through its pictures', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(ASKING_DRAFT_CARD, false);

      assert.strictEqual(container.textContent, UNAVAILABLE);
      assert.isNull(fileInputOf(container));
    });
  });

  it.effect('says photos cannot be added when the host cannot upload and the card asks for a reference photo', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(REFERENCE_DRAFT_CARD, false);

      assert.strictEqual(container.textContent, UNAVAILABLE);
    });
  });

  it.effect('draws nothing for a card that takes no photo, with or without upload', () => {
    return Effect.gen(function* () {
      const capable = yield* renderedUpload(EMPTY_DRAFT_CARD, true);
      const incapable = yield* renderedUpload(EMPTY_DRAFT_CARD, false);

      assert.strictEqual(capable.textContent, '');
      assert.strictEqual(incapable.textContent, '');
    });
  });

  it.effect('draws no button for a card whose photos are its pictures', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(ASKING_DRAFT_CARD, true);

      assert.isNull(fileInputOf(container));
    });
  });

  it.effect('says the requested reference photo uploads while it saves', () => {
    return Effect.gen(function* () {
      const container = yield* renderedUpload(REFERENCE_DRAFT_CARD, true, savingPhoto(OUTFIT_SLOT));

      assert.strictEqual(container.querySelector('label')?.textContent, 'Uploading…');
    });
  });
});
