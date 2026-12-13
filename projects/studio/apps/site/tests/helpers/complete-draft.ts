import { DateTime } from 'effect';

import { Composition } from '#src/features/drafts/model/composition.ts';
import { DraftIdSchema, ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';

/**
 * Metadata of a stored reference image.
 */
export const image = (id: string) => {
  return {
    height: 256,
    id: ImageIdSchema.make(id),
    mime: 'image/png',
    width: 256,
  };
};

/**
 * Complete draft with layout, the walk-through mode, a confirmed operation and both references.
 */
export const draft = () => {
  return Composition.make({
    answers: {
      generationMode: {
        id: 'walk_through',
        label: 'Walk through',
      },
      operation: {
        id: 'replace',
        label: 'Replace',
      },
    },
    boxes: layout(),
    held: false,
    id: DraftIdSchema.make('draft'),
    outfits: [],
    person: image('person-image'),
    prompt: CAPTION,
    references: [],
    resolution: '2k',
    revisionPending: false,
    scene: image('scene-image'),
    updated: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'),
  });
};
