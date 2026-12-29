// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import { DRAWN_FIELDS, DRAWN_FIELDS_BY_DEFAULT } from '#src/shared/model/screen-drawn-fields.ts';
import { EchoEffect } from '#src/shared/model/screen-effect.ts';
import { effectsOf } from '#src/shared/model/screen-lists.ts';
import { DrawingName } from '#src/shared/model/screen-measures.ts';
import { GlitchEffect, PixelateEffect, TwirlEffect, WarpEffect, ZoomPulseEffect } from '#src/shared/model/screen-place-effect.ts';

/**
 * An effect on the mask of a layer: the kinds that move a drawing or repeat it. The
 * others work on colours or light, and a mask has neither, so a glitch parts none of it.
 */
const MaskEffect = Schema.Union([PixelateEffect, TwirlEffect, WarpEffect, GlitchEffect, ZoomPulseEffect, EchoEffect], {
  mode: 'oneOf',
});

/**
 * The effects of a mask.
 */
const effects = effectsOf(MaskEffect)
  .annotate({
    description:
      'Its effects, each working on what the one before it left. A mask takes those that move the drawing or repeat it: `Pixelate`, `Twirl`, `Warp`, `Glitch`, `ZoomPulse` and `Echo`. What it draws counts towards the 24 pictures of the layers: as many as its drawing takes, times its echoes.',
  })
  .pipe(Schema.optionalKey);

/**
 * Whether a mask is inverted.
 */
const isInverted = Schema.Boolean.annotate({
  description: 'Whether the layer shows where the drawing is not.',
}).pipe(Schema.optionalKey);

/**
 * How strongly a mask masks.
 */
const level = pictureNumbersOf(LEVEL)
  .annotate({
    description: 'How strongly it masks. At 0 the layer shows whole.',
  })
  .pipe(Schema.optionalKey);

/**
 * What an override changes in the mask of its layer.
 */
export const ScreenMaskChange = Schema.Struct({
  ...DRAWN_FIELDS,
  drawing: DrawingName.annotate({
    description: 'The drawing it masks with, by its name, one the Desk stored. Left out, it is the one the layer’s mask has, and a layer without a mask stays without one.',
  }).pipe(Schema.optionalKey),
  effects,
  isInverted,
  level,
});

/**
 * What an override changes in the mask of its layer.
 */
export type ScreenMaskChange = typeof ScreenMaskChange.Type;

/**
 * A drawing that masks a layer of a picture: the layer shows where the
 * drawing is, by how much the drawing covers and not by its colours.
 */
export const ScreenMask = Schema.Struct({
  ...DRAWN_FIELDS_BY_DEFAULT,
  drawing: DrawingName.annotate({
    description: 'The drawing it masks with, by its name, one the Desk stored. It follows the drawing: storing the name again changes the mask. Every mask of a layer names one.',
  }),
  effects,
  isInverted: isInverted.annotate({
    default: false,
  }),
  level: level.annotate({
    default: Level.make(1),
  }),
});

/**
 * A drawing that masks a layer of a picture.
 */
export type ScreenMask = typeof ScreenMask.Type;
