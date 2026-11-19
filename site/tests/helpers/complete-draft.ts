import { DateTime } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import { IdentifierSchema } from '@/shared/model/identity';

import { CAPTION, layout } from './draft-inputs.ts';

/**
 * Metadata of a stored reference image.
 */
export const image = (id: string) => {
  return { height: 256, id, mime: 'image/png', width: 256 };
};

/**
 * Complete draft with layout, choices and both references.
 */
export const draft = () => {
  return Composition.make({
    boxes: layout(),
    choices: { pose: { id: 'seated' } },
    id: IdentifierSchema.make('draft'),
    outfits: [],
    parent: null,
    person: image('person-image'),
    prompt: CAPTION,
    references: [],
    resolution: '2k',
    revision_pending: false,
    scene: image('scene-image'),
    updated: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'),
  });
};
