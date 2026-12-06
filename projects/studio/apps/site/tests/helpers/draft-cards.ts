import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect, Schema } from 'effect';

import { type DraftCardRole, DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { UploadStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { SURPRISE_ME_MODE, WALK_THROUGH_MODE } from '#tests/helpers/generation-modes.ts';

/**
 * A draft with no attachments, no chosen options and no prompt: what a new draft shows.
 */
export const EMPTY_DRAFT_CARD = DraftCardSchema.make({
  attachments: {
    person: false,
    references: 0,
    scene: false,
  },
  choices: [],
  id: DraftIdSchema.make('draft-7'),
  modes: [],
  photos: [],
  prompt: '',
  resolution: '2k',
  thumbnails: [],
});

/**
 * A new draft whose card takes its scene and person photos through their pictures.
 */
export const ASKING_DRAFT_CARD = DraftCardSchema.make({
  ...EMPTY_DRAFT_CARD,
  photos: UploadStageIdSchema.literals,
});

/**
 * The slot of the outfit reference photo a card asks for through its button.
 */
export const OUTFIT_SLOT = UploadSlotSchema.cases.Reference.make({
  purpose: 'Use this outfit',
  referenceKey: ReferenceKeySchema.make('outfit'),
});

/**
 * A draft whose card asks for the outfit reference photo through its button.
 */
export const REFERENCE_DRAFT_CARD = DraftCardSchema.make({
  ...EMPTY_DRAFT_CARD,
  upload: OUTFIT_SLOT,
});

/**
 * The thumbnail of an attachment, as its card carries it.
 */
const thumbnailOf = (role: DraftCardRole) => {
  return {
    data: png({
      height: 8,
      width: 8,
    }),
    mime: 'image/png',
    role,
  };
};

/**
 * A draft with a scene and a person, a prompt and two chosen options.
 */
export const ATTACHED_DRAFT_CARD = DraftCardSchema.make({
  ...EMPTY_DRAFT_CARD,
  attachments: {
    person: true,
    references: 1,
    scene: true,
  },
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
  prompt: 'Edit image 1 by replacing the person with the person from image 2.',
  thumbnails: [thumbnailOf('scene'), thumbnailOf('person')],
});

/**
 * A draft with a scene and a person whose card offers both generation modes, and whose pictures replace their photos.
 */
export const MODE_DRAFT_CARD = DraftCardSchema.make({
  ...ATTACHED_DRAFT_CARD,
  modes: [SURPRISE_ME_MODE, WALK_THROUGH_MODE],
  photos: UploadStageIdSchema.literals,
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
 * The tool result the host sends for a tool whose `_meta` carries the card.
 */
export const toolResultOf = (card: typeof DraftCardSchema.Type) => {
  return Effect.map(Schema.encodeEffect(DraftCardSchema)(card), (draftCard) => {
    return {
      _meta: {
        draftCard,
      },
    };
  });
};
