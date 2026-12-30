import { Function, Schema, Struct } from 'effect';

import { wirePictureCounts, wirePictureNumbers } from '#src/shared/api/channel-wire.ts';
import { WireColour } from '#src/shared/api/colour-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { WireDrawingElement } from '#src/shared/api/screen-drawings-wire.ts';
import { WireMaskEffect, WireScreenEffect } from '#src/shared/api/screen-effect-wire.ts';
import { WireDrawingOrder, WireDrawingPaint, WireDrawingReveal, WireScreenBlend, WireScreenCurve, WireScreenDirection, WireScreenGenerator } from '#src/shared/api/screen-words-wire.ts';
import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { CONTRAST, CYCLE_PHASE, DISTORTION, OUTLINE, POSITION, REVEAL_ANGLE, ROTATION, SCALE, STRETCH } from '#src/shared/model/screen-channels.ts';
import type { DRAWN_FIELDS } from '#src/shared/model/screen-drawn-fields.ts';
import type { ScreenLayerParameters } from '#src/shared/model/screen-layer-parameters.ts';
import { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';
import { effectsOf, elementsOf, paletteOf } from '#src/shared/model/screen-lists.ts';
import { ScreenMask, ScreenMaskChange } from '#src/shared/model/screen-mask.ts';
import { CycleBeats, FormCount, NoiseOctaves, RepeatCount, SegmentCount, VariationSeed } from '#src/shared/model/screen-measures.ts';

/**
 * A channel of a layer or its mask that is a share.
 */
const share = Function.constant(wirePictureNumbers(LEVEL));

/**
 * A place of either, across or up.
 */
const position = Function.constant(wirePictureNumbers(POSITION));

/**
 * The fields that `FPerihelionScreenLayerParameters` and `FPerihelionScreenMask` share as Remote Control reads them.
 */
const DRAWN = {
  draw: share,
  drawOrder: Function.constant(deskOptional('DrawOrder', WireDrawingOrder)),
  fill: share,
  outline: Function.constant(wirePictureNumbers(OUTLINE)),
  positionAcross: position,
  positionUp: position,
  reveal: share,
  revealAngle: Function.constant(wirePictureNumbers(REVEAL_ANGLE)),
  revealKind: Function.constant(deskOptional('RevealKind', WireDrawingReveal)),
  rotation: Function.constant(wirePictureNumbers(ROTATION)),
  scale: Function.constant(wirePictureNumbers(SCALE)),
  stretch: Function.constant(wirePictureNumbers(STRETCH)),
  trace: share,
};

/**
 * The names of those fields.
 */
const DRAWN_NAMES = {
  draw: 'Draw',
  drawOrder: 'DrawOrder',
  fill: 'Fill',
  outline: 'Outline',
  positionAcross: 'PositionAcross',
  positionUp: 'PositionUp',
  reveal: 'Reveal',
  revealAngle: 'RevealAngle',
  revealKind: 'RevealKind',
  rotation: 'Rotation',
  scale: 'Scale',
  stretch: 'Stretch',
  trace: 'Trace',
} as const satisfies { readonly [Key in keyof typeof DRAWN_FIELDS]: string };

/**
 * The fields of `FPerihelionScreenMask` as Remote Control reads them.
 */
const MASK = {
  ...DRAWN,
  effects: Function.constant(Schema.optionalKey(effectsOf(WireMaskEffect))),
  isInverted: Function.constant(deskOptional('bIsInverted', Schema.Boolean)),
  level: share,
};

/**
 * The names of its fields, `Drawing` among them, which is written as it is.
 */
const MASK_NAMES = {
  ...DRAWN_NAMES,
  drawing: 'Drawing',
  effects: 'Effects',
  isInverted: 'bIsInverted',
  level: 'Level',
} as const satisfies { readonly [Key in keyof typeof ScreenMask.fields]: string };

/**
 * `FPerihelionScreenMask` of a layer.
 */
const WireScreenMask = ScreenMask.mapFields(Struct.evolve(MASK)).pipe(Schema.encodeKeys(MASK_NAMES));

/**
 * `FPerihelionScreenMask` of an override.
 */
const WireScreenMaskChange = ScreenMaskChange.mapFields(Struct.evolve(MASK)).pipe(Schema.encodeKeys(MASK_NAMES));

/**
 * How many times a layer stands beside itself.
 */
const repeat = Function.constant(wirePictureCounts(RepeatCount));

/**
 * The fields of `FPerihelionScreenLayerParameters` as Remote Control reads
 * them but its mask: channels, two lists, and the others each a `TOptional`.
 */
const PARAMETERS = {
  ...DRAWN,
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
  elements: Function.constant(Schema.optionalKey(elementsOf(WireDrawingElement))),
  first: share,
  glow: share,
  isMirroredAcross: Function.constant(deskOptional('bIsMirroredAcross', Schema.Boolean)),
  isMirroredUp: Function.constant(deskOptional('bIsMirroredUp', Schema.Boolean)),
  level: share,
  paint: Function.constant(deskOptional('Paint', WireDrawingPaint)),
  palette: Function.constant(Schema.optionalKey(paletteOf(WireColour))),
  paletteShift: share,
  phase: Function.constant(wirePictureNumbers(CYCLE_PHASE)),
  repeatAcross: repeat,
  repeatUp: repeat,
  second: share,
  seed: Function.constant(deskOptional('Seed', VariationSeed)),
  segments: Function.constant(wirePictureCounts(SegmentCount)),
  softness: share,
  width: share,
};

/**
 * The names of the fields of `FPerihelionScreenLayerParameters`, `Drawing` among them, which is written as it is.
 */
const PARAMETER_NAMES = {
  ...DRAWN_NAMES,
  beats: 'Beats',
  blend: 'Blend',
  contrast: 'Contrast',
  count: 'Count',
  curve: 'Curve',
  density: 'Density',
  detail: 'Detail',
  direction: 'Direction',
  distortion: 'Distortion',
  drawing: 'Drawing',
  effects: 'Effects',
  elements: 'Elements',
  first: 'First',
  glow: 'Glow',
  isMirroredAcross: 'bIsMirroredAcross',
  isMirroredUp: 'bIsMirroredUp',
  level: 'Level',
  mask: 'Mask',
  paint: 'Paint',
  palette: 'Palette',
  paletteShift: 'PaletteShift',
  phase: 'Phase',
  repeatAcross: 'RepeatAcross',
  repeatUp: 'RepeatUp',
  second: 'Second',
  seed: 'Seed',
  segments: 'Segments',
  softness: 'Softness',
  width: 'Width',
} as const satisfies { readonly [Key in keyof typeof ScreenLayerParameters.fields]: string };

/**
 * `FPerihelionScreenLayer`, a layer of a picture.
 */
export const WireScreenLayer = ScreenLayer.mapFields(
  Struct.evolve({
    ...PARAMETERS,
    generator: Function.constant(WireScreenGenerator),
    mask: Function.constant(Schema.optionalKey(WireScreenMask)),
  }),
  {
    unsafePreserveChecks: true,
  },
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
export const WireScreenOverride = ScreenOverride.mapFields(
  Struct.evolve({
    ...PARAMETERS,
    mask: Function.constant(Schema.optionalKey(WireScreenMaskChange)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    ...PARAMETER_NAMES,
    name: 'Name',
  }),
);
