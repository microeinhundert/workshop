// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/views';
import { Array, Effect, Option } from 'effect';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { DraftCardMedia } from '#src/features/drafts/ui/draft-card/draft-card-media.ts';
import { savingPhoto } from '#tests/helpers/card-saves.ts';
import { ASKING_DRAFT_CARD, ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD } from '#tests/helpers/draft-cards.ts';

/**
 * The media of a card, as a page draws it, for a host that can upload or not and with the given save status.
 */
const renderedMedia = (card: typeof DraftCardSchema.Type, canUpload: boolean, upload: typeof UploadStatusSchema.Type = UploadStatusSchema.cases.Idle.make({})) => {
  return renderedSendingView((h, sent) => {
    return h.div.children(
      DraftCardMedia(h, {
        onChooseFiles: (slot) => {
          return sent(`choose-${slot._tag}`);
        },
        props: {
          canUpload,
          card,
          upload,
        },
      }),
    );
  });
};

/**
 * The names of the file inputs inside a rendered control.
 */
const inputNamesOf = (container: Element) => {
  return Array.map(Array.fromIterable(container.querySelectorAll('input[type="file"]')), (input) => {
    return input.getAttribute('aria-label');
  });
};

/**
 * A card that takes both photos while they are attached.
 */
const REPLACING_CARD = DraftCardSchema.make({
  ...ATTACHED_DRAFT_CARD,
  photos: ASKING_DRAFT_CARD.photos,
});

layer(TestHost.layer())('Draft card media', (it) => {
  it.effect('makes the empty scene and person pictures the upload controls of their photos, showing their names', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(ASKING_DRAFT_CARD, true);

      assert.deepStrictEqual(inputNamesOf(container), ['Upload your scene photo', 'Upload your person photo']);
      assert.include(container.textContent, 'Upload your scene photo');
      assert.include(container.textContent, 'Upload your person photo');
      assert.notInclude(container.textContent, 'Not attached yet');
    });
  });

  it.effect('names the controls of attached pictures as replacements', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(REPLACING_CARD, true);

      assert.deepStrictEqual(inputNamesOf(container), ['Replace your scene photo', 'Replace your person photo']);
      assert.strictEqual(container.querySelectorAll('img[alt]:not([alt=""])').length, 2);
    });
  });

  it.effect('shows each attached picture over a blurred copy of itself', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(REPLACING_CARD, true);

      assert.strictEqual(container.querySelectorAll('[aria-hidden="true"] img').length, 2);
    });
  });

  it.effect('draws plain figures when the card takes no photo', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(EMPTY_DRAFT_CARD, true);

      assert.deepStrictEqual(inputNamesOf(container), []);
      assert.strictEqual(container.querySelectorAll('figure').length, 2);
      assert.include(container.textContent, 'Not attached yet');
    });
  });

  it.effect('draws plain figures when the host cannot upload', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(ASKING_DRAFT_CARD, false);

      assert.deepStrictEqual(inputNamesOf(container), []);
      assert.include(container.textContent, 'Not attached yet');
    });
  });

  it.effect('disables the file inputs while a save is under way', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(ASKING_DRAFT_CARD, true, savingPhoto(photoSlot('scene')));

      assert.isTrue(
        Array.every(Array.fromIterable(container.querySelectorAll('input[type="file"]')), (input) => {
          return input.hasAttribute('disabled');
        }),
      );
    });
  });

  it.effect('keeps the file inputs enabled while no save is under way', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(ASKING_DRAFT_CARD, true);

      assert.isFalse(
        Array.some(Array.fromIterable(container.querySelectorAll('input[type="file"]')), (input) => {
          return input.hasAttribute('disabled');
        }),
      );
    });
  });

  it.effect('shows the preview of the photo uploading for a picture beneath the word that it uploads', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(ASKING_DRAFT_CARD, true, savingPhoto(photoSlot('person'), Option.some('data:image/png;base64,cGhvdG8=')));

      assert.strictEqual(container.querySelector('img')?.getAttribute('src'), 'data:image/png;base64,cGhvdG8=');
      assert.include(container.textContent, 'Uploading…');
      assert.include(container.textContent, 'Upload your scene photo');
    });
  });

  it.effect('says a picture uploads before its preview is read', () => {
    return Effect.gen(function* () {
      const container = yield* renderedMedia(ASKING_DRAFT_CARD, true, savingPhoto(photoSlot('scene')));

      assert.isNull(container.querySelector('img'));
      assert.include(container.textContent, 'Uploading…');
    });
  });
});
