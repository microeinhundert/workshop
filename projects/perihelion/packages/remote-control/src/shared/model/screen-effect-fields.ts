// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { pictureNumbersOf } from '#src/shared/model/picture-channel.ts';

/**
 * What the kind of an effect is to it.
 */
export const EFFECT_KIND = 'What the effect does. The kind says which of the other fields the effect takes.';

/**
 * How much of an effect shows.
 */
export const effectWet = pictureNumbersOf(LEVEL)
  .annotate({
    default: Level.make(1),
    description: 'How much of the effect shows: 0 leaves the layer as it was, 1 shows the effect alone.',
  })
  .pipe(Schema.optionalKey);
