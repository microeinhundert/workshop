// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import type { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { DraftCardModes } from '#src/features/drafts/ui/draft-card/draft-card-modes.ts';
import { ATTACHED_DRAFT_CARD, MODE_DRAFT_CARD } from '#tests/helpers/draft-cards.ts';

/**
 * The mode buttons of a card that offers both modes, as a page draws them, with the given save status.
 */
const renderedModes = (upload: typeof UploadStatusSchema.Type, card: typeof DraftCardSchema.Type = MODE_DRAFT_CARD) => {
  return renderedSendingView((h, sent) => {
    return h.div.children(
      ...DraftCardModes(h, {
        onChooseMode: (mode) => {
          return sent(`choose-${mode.id}`);
        },
        props: {
          card,
          upload,
        },
      }),
    );
  });
};

/**
 * The buttons inside a rendered control.
 */
const buttonsOf = (container: Element) => {
  return Array.fromIterable(container.querySelectorAll('button'));
};

layer(TestHost.layer())('Draft card modes', (it) => {
  it.effect('draws a button with the label of each mode and its details beneath it', () => {
    return Effect.gen(function* () {
      const container = yield* renderedModes(UploadStatusSchema.cases.Idle.make({}));

      assert.deepStrictEqual(
        Array.map(buttonsOf(container), (button) => {
          return button.textContent;
        }),
        ['Surprise me', 'Walk through'],
      );

      assert.include(container.textContent, 'I choose the creative answers for you.');
      assert.include(container.textContent, 'Choose the creative details step by step.');
      assert.strictEqual(container.querySelector('section')?.getAttribute('aria-label'), 'Generation mode');
    });
  });

  it.effect('disables every button while the chosen mode is saving, and says so', () => {
    return Effect.gen(function* () {
      const container = yield* renderedModes(UploadStatusSchema.cases.Saving.make({}));

      assert.isTrue(
        Array.every(buttonsOf(container), (button) => {
          return button.hasAttribute('disabled');
        }),
      );

      assert.include(container.querySelector('[role="status"]')?.textContent, 'Saving your choice and starting the composition');
    });
  });

  it.effect('keeps the buttons enabled after a failed save, and shows the reason', () => {
    return Effect.gen(function* () {
      const container = yield* renderedModes(
        UploadStatusSchema.cases.Failed.make({
          message: 'The draft is not ready.',
        }),
      );

      assert.isFalse(buttonsOf(container)[0]?.hasAttribute('disabled'));
      assert.strictEqual(container.querySelector('[role="alert"]')?.textContent, 'The draft is not ready.');
    });
  });

  it.effect('draws nothing for a card that offers no mode', () => {
    return Effect.gen(function* () {
      const container = yield* renderedModes(UploadStatusSchema.cases.Idle.make({}), ATTACHED_DRAFT_CARD);

      assert.isNull(container.querySelector('section'));
    });
  });
});
