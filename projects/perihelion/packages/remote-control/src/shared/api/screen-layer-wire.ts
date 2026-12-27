import { Function, Schema, Struct } from 'effect';

import { wirePictureCounts, wirePictureNumbers } from '#src/shared/api/channel-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { WireDrawingElement } from '#src/shared/api/screen-drawings-wire.ts';
import { WireScreenEffect } from '#src/shared/api/screen-effect-wire.ts';
import { WireDrawingOrder, WireDrawingPaint, WireDrawingReveal, WireScreenBlend, WireScreenCurve, WireScreenDirection, WireScreenGenerator } from '#src/shared/api/screen-words-wire.ts';
import { WireColour } from '#src/shared/api/stage-wire.ts';
import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { CONTRAST, CYCLE_PHASE, DISTORTION, OUTLINE, POSITION, REVEAL_ANGLE, ROTATION, SCALE, STRETCH } from '#src/shared/model/screen-channels.ts';
import type { ScreenLayerParameters } from '#src/shared/model/screen-layer-parameters.ts';
import { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';
import { effectsOf, elementsOf, paletteOf } from '#src/shared/model/screen-lists.ts';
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
  draw: share,
  drawOrder: Function.constant(deskOptional('DrawOrder', WireDrawingOrder)),
  effects: Function.constant(Schema.optionalKey(effectsOf(WireScreenEffect))),
  elements: Function.constant(Schema.optionalKey(elementsOf(WireDrawingElement))),
  fill: share,
  first: share,
  glow: share,
  isMirroredAcross: Function.constant(deskOptional('bIsMirroredAcross', Schema.Boolean)),
  isMirroredUp: Function.constant(deskOptional('bIsMirroredUp', Schema.Boolean)),
  level: share,
  outline: Function.constant(wirePictureNumbers(OUTLINE)),
  paint: Function.constant(deskOptional('Paint', WireDrawingPaint)),
  palette: Function.constant(Schema.optionalKey(paletteOf(WireColour))),
  paletteShift: share,
  phase: Function.constant(wirePictureNumbers(CYCLE_PHASE)),
  positionAcross: position,
  positionUp: position,
  repeatAcross: repeat,
  repeatUp: repeat,
  reveal: share,
  revealAngle: Function.constant(wirePictureNumbers(REVEAL_ANGLE)),
  revealKind: Function.constant(deskOptional('RevealKind', WireDrawingReveal)),
  rotation: Function.constant(wirePictureNumbers(ROTATION)),
  scale: Function.constant(wirePictureNumbers(SCALE)),
  second: share,
  seed: Function.constant(deskOptional('Seed', VariationSeed)),
  segments: Function.constant(wirePictureCounts(SegmentCount)),
  softness: share,
  stretch: Function.constant(wirePictureNumbers(STRETCH)),
  trace: share,
  width: share,
};

/**
 * The names of the fields of `FPerihelionScreenLayerParameters`, `Drawing` among them, which is written as it is.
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
  draw: 'Draw',
  drawing: 'Drawing',
  drawOrder: 'DrawOrder',
  effects: 'Effects',
  elements: 'Elements',
  fill: 'Fill',
  first: 'First',
  glow: 'Glow',
  isMirroredAcross: 'bIsMirroredAcross',
  isMirroredUp: 'bIsMirroredUp',
  level: 'Level',
  outline: 'Outline',
  paint: 'Paint',
  palette: 'Palette',
  paletteShift: 'PaletteShift',
  phase: 'Phase',
  positionAcross: 'PositionAcross',
  positionUp: 'PositionUp',
  repeatAcross: 'RepeatAcross',
  repeatUp: 'RepeatUp',
  reveal: 'Reveal',
  revealAngle: 'RevealAngle',
  revealKind: 'RevealKind',
  rotation: 'Rotation',
  scale: 'Scale',
  second: 'Second',
  seed: 'Seed',
  segments: 'Segments',
  softness: 'Softness',
  stretch: 'Stretch',
  trace: 'Trace',
  width: 'Width',
} as const satisfies { readonly [Key in keyof typeof ScreenLayerParameters.fields]: string };

/**
 * `FPerihelionScreenLayer`, a layer of a picture.
 */
export const WireScreenLayer = ScreenLayer.mapFields(
  Struct.evolve({
    ...PARAMETERS,
    generator: Function.constant(WireScreenGenerator),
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
export const WireScreenOverride = ScreenOverride.mapFields(Struct.evolve(PARAMETERS), {
  unsafePreserveChecks: true,
}).pipe(
  Schema.encodeKeys({
    ...PARAMETER_NAMES,
    name: 'Name',
  }),
);
