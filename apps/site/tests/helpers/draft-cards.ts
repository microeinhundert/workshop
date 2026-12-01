import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Effect, Schema } from 'effect';
import { Base64 } from 'effect/encoding';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A draft with no attachments, no chosen options and no prompt: what a new draft shows.
 */
export const EMPTY_DRAFT_CARD = DraftCardSchema.make({
  attachments: {
    person: false,
    references: 0,
    scene: false,
  },
  awaiting: 'user',
  choices: [],
  id: DraftIdSchema.make('draft-7'),
  next: 'Scene photo',
  prompt: '',
  resolution: '2k',
  thumbnails: [],
});

/**
 * The thumbnail of an attachment, as its card carries it.
 */
const thumbnailOf = (role: 'person' | 'scene') => {
  return {
    data: Base64.encode(
      png({
        height: 8,
        width: 8,
      }),
    ),
    mime: 'image/png',
    role,
  };
};

/**
 * A draft with a scene and a person, a prompt and two chosen options, waiting for the assistant.
 */
export const ATTACHED_DRAFT_CARD = DraftCardSchema.make({
  ...EMPTY_DRAFT_CARD,
  attachments: {
    person: true,
    references: 1,
    scene: true,
  },
  awaiting: 'assistant',
  choices: [
    {
      label: 'Walk through',
      stage: 'Generation mode',
    },
    {
      label: 'Replace a person',
      stage: 'Placement mode',
    },
  ],
  next: 'Pose',
  prompt: 'Edit image 1 by replacing the person with the person from image 2.',
  thumbnails: [thumbnailOf('scene'), thumbnailOf('person')],
});

/**
 * A draft whose scene is a share-alike snapshot, with its credit and the warning that goes with it.
 */
export const SHARE_ALIKE_DRAFT_CARD = DraftCardSchema.make({
  ...ATTACHED_DRAFT_CARD,
  sceneCredit: {
    attribution: 'Ada Example / Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photo_1.jpg',
    warning: 'This scene is under a share-alike licence, so the composite carries share-alike obligations: share it under the same licence and credit the scene as above.',
  },
});

/**
 * The `ui/notifications/tool-result` the host sends for a tool result that carries the card in its `_meta`.
 */
export const toolResultOf = (card: typeof DraftCardSchema.Type) => {
  return Effect.map(Schema.encodeEffect(DraftCardSchema)(card), (draftCard) => {
    return {
      jsonrpc: '2.0',
      method: 'ui/notifications/tool-result',
      params: {
        _meta: {
          draftCard,
        },
      },
    };
  });
};
