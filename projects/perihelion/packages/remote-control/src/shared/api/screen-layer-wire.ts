import { Function, Schema, Struct } from 'effect';

import { wirePictureCounts, wirePictureNumbers } from '#src/shared/api/channel-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { WireScreenEffect } from '#src/shared/api/screen-effect-wire.ts';
import { WireScreenBlend, WireScreenCurve, WireScreenDirection, WireScreenGenerator } from '#src/shared/api/screen-words-wire.ts';
import { WireColour } from '#src/shared/api/stage-wire.ts';
import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { CONTRAST, CYCLE_PHASE, DISTORTION, POSITION, ROTATION, SCALE, STRETCH } from '#src/shared/model/screen-channels.ts';
import { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';
import { effectsOf, paletteOf } from '#src/shared/model/screen-lists.ts';
import { CycleBeats, FormCount, NoiseOctaves, RepeatCount, SegmentCount, VariationSeed } from '#src/shared/model/screen-measures.ts';

/**
 * A channel of a layer that is a share.
 */
const share = Function.constant(wirePictureNumbers(LEVEL));

/**
 * A place of a layer, across or up.
 */
const position = Function.constant(wirePictureNumbers(POSITION));

/**
 * How many times a layer stands beside itself.
 */
const repeat = Function.constant(wirePictureCounts(RepeatCount));

/**
 * The fields of `FPerihelionScreenLayerParameters` as Remote Control reads them: channels, two lists, and the others
 * each a `TOptional`.
 */
const PARAMETERS = {
  beats: Function.constant(deskOptional('Beats', CycleBeats)),
  blend: Function.constant(deskOptional('Blend', WireScreenBlend)),
  contrast: Function.constant(wirePictureNumbers(CONTRAST)),
  count: Function.constant(wirePictureCounts(FormCount)),
  curve: Function.constant(deskOptional('Curve', WireScreenCurve)),
  density: share,
  detail: Function.constant(wirePictureCounts(NoiseOctaves)),
  direction: Function.constant(deskOptional('Direction', WireScreenDirection)),
  distortion: Function.constant(wirePictureNumbers(DISTORTION)),
  effects: Function.constant(Schema.optionalKey(effectsOf(WireScreenEffect))),
  first: share,
  glow: share,
  isMirroredAcross: Function.constant(deskOptional('bIsMirroredAcross', Schema.Boolean)),
  isMirroredUp: Function.constant(deskOptional('bIsMirroredUp', Schema.Boolean)),
  level: share,
  palette: Function.constant(Schema.optionalKey(paletteOf(WireColour))),
  paletteShift: share,
  phase: Function.constant(wirePictureNumbers(CYCLE_PHASE)),
  positionAcross: position,
  positionUp: position,
  repeatAcross: repeat,
  repeatUp: repeat,
  rotation: Function.constant(wirePictureNumbers(ROTATION)),
  scale: Function.constant(wirePictureNumbers(SCALE)),
  second: share,
  seed: Function.constant(deskOptional('Seed', VariationSeed)),
  segments: Function.constant(wirePictureCounts(SegmentCount)),
  softness: share,
  stretch: Function.constant(wirePictureNumbers(STRETCH)),
  width: share,
};

/**
 * The names of the fields of `FPerihelionScreenLayerParameters`.
 */
const PARAMETER_NAMES = {
  beats: 'Beats',
  blend: 'Blend',
  contrast: 'Contrast',
  count: 'Count',
  curve: 'Curve',
  density: 'Density',
  detail: 'Detail',
  direction: 'Direction',
  distortion: 'Distortion',
  effects: 'Effects',
  first: 'First',
  glow: 'Glow',
  isMirroredAcross: 'bIsMirroredAcross',
  isMirroredUp: 'bIsMirroredUp',
  level: 'Level',
  palette: 'Palette',
  paletteShift: 'PaletteShift',
  phase: 'Phase',
  positionAcross: 'PositionAcross',
  positionUp: 'PositionUp',
  repeatAcross: 'RepeatAcross',
  repeatUp: 'RepeatUp',
  rotation: 'Rotation',
  scale: 'Scale',
  second: 'Second',
  seed: 'Seed',
  segments: 'Segments',
  softness: 'Softness',
  stretch: 'Stretch',
  width: 'Width',
} as const satisfies { readonly [Key in keyof typeof PARAMETERS]: string };

/**
 * `FPerihelionScreenLayer`, a layer of a picture.
 */
export const WireScreenLayer = ScreenLayer.mapFields(
  Struct.evolve({
    ...PARAMETERS,
    generator: Function.constant(WireScreenGenerator),
  }),
).pipe(
  Schema.encodeKeys({
    ...PARAMETER_NAMES,
    generator: 'Generator',
    name: 'Name',
  }),
);

/**
 * `FPerihelionScreenOverride`, what a use changes in a layer.
 */
export const WireScreenOverride = ScreenOverride.mapFields(Struct.evolve(PARAMETERS)).pipe(
  Schema.encodeKeys({
    ...PARAMETER_NAMES,
    name: 'Name',
  }),
);
