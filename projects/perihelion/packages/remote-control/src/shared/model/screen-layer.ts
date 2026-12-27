import { Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { DESK_NAME_FORM } from '#src/shared/model/desk-name.ts';
import { ScreenLayerParameters } from '#src/shared/model/screen-layer-parameters.ts';
import { CycleDegrees, LayerName, LightPower, PictureScale, PictureStretch, PictureTurn, PictureUnits, RepeatCount, SegmentCount, VariationSeed } from '#src/shared/model/screen-measures.ts';
import { ScreenGenerator } from '#src/shared/model/screen-words.ts';

/**
 * The fields a layer and an override share, each without what a layer takes where it leaves the field out.
 */
const { blend, contrast, curve, direction, isMirroredAcross, isMirroredUp, level, palette, paletteShift, phase, positionAcross, positionUp, repeatAcross, repeatUp, rotation, scale, seed, segments, stretch } = ScreenLayerParameters.fields;

/**
 * A layer of a picture on the screens: what draws it, with what, and how its light goes over the layers beneath it. A
 * parameter without a default of its own here takes its generator's where it is left out (`GENERATOR_DEFAULTS`).
 */
export const ScreenLayer = Schema.Struct({
  ...ScreenLayerParameters.fields,
  blend: blend.annotate({
    default: 'add',
  }),
  contrast: contrast.annotate({
    default: LightPower.make(1),
  }),
  curve: curve.annotate({
    default: 'linear',
  }),
  direction: direction.annotate({
    default: 'forward',
  }),
  generator: ScreenGenerator.annotate({
    description: 'What draws it. Every layer gives one.',
  }),
  isMirroredAcross: isMirroredAcross.annotate({
    default: false,
  }),
  isMirroredUp: isMirroredUp.annotate({
    default: false,
  }),
  level: level.annotate({
    default: Level.make(1),
  }),
  name: LayerName.annotate({
    description: `Its name. Every layer gives one, which no other layer of the picture has. ${DESK_NAME_FORM}`,
  }),
  palette: palette.annotate({
    description: 'Its colours, from the one for its darkest parts to the one for its brightest. Left out, it takes the show’s second colour and its first.',
  }),
  paletteShift: paletteShift.annotate({
    default: Level.make(0),
  }),
  phase: phase.annotate({
    default: CycleDegrees.make(0),
  }),
  positionAcross: positionAcross.annotate({
    default: PictureUnits.make(0),
  }),
  positionUp: positionUp.annotate({
    default: PictureUnits.make(0),
  }),
  repeatAcross: repeatAcross.annotate({
    default: RepeatCount.make(1),
  }),
  repeatUp: repeatUp.annotate({
    default: RepeatCount.make(1),
  }),
  rotation: rotation.annotate({
    default: PictureTurn.make(0),
  }),
  scale: scale.annotate({
    default: PictureScale.make(1),
  }),
  seed: seed.annotate({
    default: VariationSeed.make(0),
  }),
  segments: segments.annotate({
    default: SegmentCount.make(0),
  }),
  stretch: stretch.annotate({
    default: PictureStretch.make(1),
  }),
});

/**
 * A layer of a picture on the screens.
 */
export type ScreenLayer = typeof ScreenLayer.Type;

/**
 * What a use changes in one layer of the picture it shows. What it leaves out stays as the layer has it.
 */
export const ScreenOverride = Schema.Struct({
  ...ScreenLayerParameters.fields,
  name: LayerName.annotate({
    description: 'The layer it changes, by its name. While the picture has no layer of the name, it changes nothing.',
  }),
});

/**
 * What a use changes in one layer of the picture it shows.
 */
export type ScreenOverride = typeof ScreenOverride.Type;
