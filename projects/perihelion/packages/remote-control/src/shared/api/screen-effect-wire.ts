import { Function, Schema, Struct } from 'effect';

import { wirePictureCounts, wirePictureNumbers } from '#src/shared/api/channel-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { BLOCK_SIZE, EchoCount, EFFECT_ANGLE, EFFECT_REACH, GLITCH_AMOUNT, LightSteps, PULSE_AMOUNT, SLICE_SIZE, TWIRL_AMOUNT, WARP_AMOUNT } from '#src/shared/model/screen-effect-measures.ts';
import { EchoEffect, HueShiftEffect, InvertEffect, PosteriseEffect, SplitEffect, StrobeEffect, ThresholdEffect } from '#src/shared/model/screen-effect.ts';
import { CycleBeats, VariationSeed } from '#src/shared/model/screen-measures.ts';
import { GlitchEffect, PixelateEffect, TwirlEffect, WarpEffect, ZoomPulseEffect } from '#src/shared/model/screen-place-effect.ts';

/**
 * A channel of an effect that is a share, how much of it shows among them.
 */
const share = Function.constant(wirePictureNumbers(LEVEL));

/**
 * How long an effect takes, a `TOptional`.
 */
const beats = Function.constant(deskOptional('Beats', CycleBeats));

/**
 * Which variation an effect draws, a `TOptional`.
 */
const seed = Function.constant(deskOptional('Seed', VariationSeed));

/**
 * The kind of an effect by the name Remote Control reads and writes.
 */
const kindOf = <const WireKind extends string, const Kind extends string>(wireKind: WireKind, kind: Kind) => {
  return Function.constant(Schema.Literal(wireKind).transform(kind));
};

/**
 * `Pixelate`.
 */
const WirePixelate = PixelateEffect.mapFields(
  Struct.evolve({
    kind: kindOf('Pixelate', 'pixelate'),
    size: Function.constant(wirePictureNumbers(BLOCK_SIZE)),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    kind: 'Kind',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `Twirl`.
 */
const WireTwirl = TwirlEffect.mapFields(
  Struct.evolve({
    amount: Function.constant(wirePictureNumbers(TWIRL_AMOUNT)),
    kind: kindOf('Twirl', 'twirl'),
    size: Function.constant(wirePictureNumbers(EFFECT_REACH)),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    kind: 'Kind',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `Warp`.
 */
const WireWarp = WarpEffect.mapFields(
  Struct.evolve({
    amount: Function.constant(wirePictureNumbers(WARP_AMOUNT)),
    beats,
    kind: kindOf('Warp', 'warp'),
    seed,
    size: Function.constant(wirePictureNumbers(EFFECT_REACH)),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    beats: 'Beats',
    kind: 'Kind',
    seed: 'Seed',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `Glitch`.
 */
const WireGlitch = GlitchEffect.mapFields(
  Struct.evolve({
    amount: Function.constant(wirePictureNumbers(GLITCH_AMOUNT)),
    angle: Function.constant(wirePictureNumbers(EFFECT_ANGLE)),
    beats,
    kind: kindOf('Glitch', 'glitch'),
    seed,
    size: Function.constant(wirePictureNumbers(SLICE_SIZE)),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    angle: 'Angle',
    beats: 'Beats',
    kind: 'Kind',
    seed: 'Seed',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `ZoomPulse`.
 */
const WireZoomPulse = ZoomPulseEffect.mapFields(
  Struct.evolve({
    amount: Function.constant(wirePictureNumbers(PULSE_AMOUNT)),
    beats,
    kind: kindOf('ZoomPulse', 'zoom-pulse'),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    beats: 'Beats',
    kind: 'Kind',
    wet: 'Wet',
  }),
);

/**
 * `HueShift`.
 */
const WireHueShift = HueShiftEffect.mapFields(
  Struct.evolve({
    amount: Function.constant(wirePictureNumbers(EFFECT_ANGLE)),
    beats,
    kind: kindOf('HueShift', 'hue-shift'),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    beats: 'Beats',
    kind: 'Kind',
    wet: 'Wet',
  }),
);

/**
 * `Threshold`.
 */
const WireThreshold = ThresholdEffect.mapFields(
  Struct.evolve({
    amount: share,
    kind: kindOf('Threshold', 'threshold'),
    size: share,
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    kind: 'Kind',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `Posterise`.
 */
const WirePosterise = PosteriseEffect.mapFields(
  Struct.evolve({
    count: Function.constant(wirePictureCounts(LightSteps)),
    kind: kindOf('Posterise', 'posterise'),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    count: 'Count',
    kind: 'Kind',
    wet: 'Wet',
  }),
);

/**
 * `Invert`.
 */
const WireInvert = InvertEffect.mapFields(
  Struct.evolve({
    kind: kindOf('Invert', 'invert'),
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    kind: 'Kind',
    wet: 'Wet',
  }),
);

/**
 * `Strobe`.
 */
const WireStrobe = StrobeEffect.mapFields(
  Struct.evolve({
    amount: share,
    beats,
    kind: kindOf('Strobe', 'strobe'),
    size: share,
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    beats: 'Beats',
    kind: 'Kind',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `Echo`.
 */
const WireEcho = EchoEffect.mapFields(
  Struct.evolve({
    amount: share,
    count: Function.constant(wirePictureCounts(EchoCount)),
    kind: kindOf('Echo', 'echo'),
    size: share,
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    amount: 'Amount',
    count: 'Count',
    kind: 'Kind',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `Split`.
 */
const WireSplit = SplitEffect.mapFields(
  Struct.evolve({
    angle: Function.constant(wirePictureNumbers(EFFECT_ANGLE)),
    kind: kindOf('Split', 'split'),
    size: share,
    wet: share,
  }),
).pipe(
  Schema.encodeKeys({
    angle: 'Angle',
    kind: 'Kind',
    size: 'Size',
    wet: 'Wet',
  }),
);

/**
 * `FPerihelionScreenEffect` on the mask of a layer, of the kinds a mask takes.
 */
export const WireMaskEffect = Schema.Union([WirePixelate, WireTwirl, WireWarp, WireGlitch, WireZoomPulse, WireEcho], {
  mode: 'oneOf',
});

/**
 * `FPerihelionScreenEffect`, an effect on a layer, by its kind with the fields the kind reads.
 */
export const WireScreenEffect = Schema.Union([WirePixelate, WireTwirl, WireWarp, WireGlitch, WireZoomPulse, WireHueShift, WireThreshold, WirePosterise, WireInvert, WireStrobe, WireEcho, WireSplit], {
  mode: 'oneOf',
});
