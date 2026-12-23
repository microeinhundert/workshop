import { Schema } from 'effect';

import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import {
  AnimationRotationSpeed,
  BeamDegrees,
  BladeAngle,
  ColourWheelSlot,
  FocusDistance,
  FramingRotation,
  GoboRotationSpeed,
  GoboWheelSpeed,
  PanDegrees,
  PrismRotationSpeed,
  RotatingGoboSlot,
  StaticGoboSlot,
  StrobeRate,
  TiltDegrees,
} from '#src/shared/model/head-measures.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';

/**
 * How many framing blades a moving head has, clockwise from the top as it looks down its beam.
 */
export const FRAMING_BLADE_COUNT = 4;

/**
 * How a moving head's shutter runs: steady, strobing at its rate, strobing at random, or pulsing closed or open.
 */
export const ShutterMode = Schema.Literals(['steady', 'strobe', 'random-strobe', 'pulse-close', 'pulse-open']);

/**
 * How a moving head's shutter runs.
 */
export type ShutterMode = typeof ShutterMode.Type;

/**
 * The prism in a moving head's beam: none, the circular or the linear one.
 */
export const Prism = Schema.Literals(['none', 'circular', 'linear']);

/**
 * The prism in a moving head's beam.
 */
export type Prism = typeof Prism.Type;

/**
 * One framing blade to program, each field left out where it is not programmed.
 */
export const FramingBlade = Schema.Struct({
  angle: BladeAngle.annotate({
    description: 'The blade’s angle against its own edge of the beam, degrees.',
  }).pipe(Schema.optionalKey),
  insertion: Level.annotate({
    description: 'How far the blade is pushed into the beam: 0 is out, 1 is past the centre.',
  }).pipe(Schema.optionalKey),
});

/**
 * One framing blade to program.
 */
export type FramingBlade = typeof FramingBlade.Type;

/**
 * A moving head's channels to program, each left out where it is not programmed: its position, its light, its colour,
 * its beam, the images in it and its framing. A value is the target the head's mechanics move to.
 */
export const FixtureParameters = Schema.Struct({
  animationWheel: Level.annotate({
    description: 'How far the animation wheel is in the beam: 0 is out, 1 is fully in.',
  }).pipe(Schema.optionalKey),
  animationWheelSpeed: AnimationRotationSpeed.annotate({
    description: 'The animation wheel’s rotation, degrees a second.',
  }).pipe(Schema.optionalKey),
  color: LightColour.annotate({
    description: 'A colour the Desk turns into the cyan, magenta and yellow flags that make its hue and saturation. A flag set beside it wins. The brightness stays the Dimmer’s.',
  }).pipe(Schema.optionalKey),
  colorWheel: ColourWheelSlot.annotate({
    description: 'The colour wheel’s slot: 0 open, 1 red, 2 blue, 3 light red, 4 green, 5 deep blue. A fraction splits the beam between two neighbours.',
  }).pipe(Schema.optionalKey),
  cto: Level.annotate({
    description: 'The colour temperature correction: 0 is the head’s own 6,700 K, 1 the warmest, 3,000 K.',
  }).pipe(Schema.optionalKey),
  cyan: Level.annotate({
    description: 'The cyan flag: 0 is out of the beam, 1 is fully in, which takes the red out.',
  }).pipe(Schema.optionalKey),
  dimmer: Level.annotate({
    description: 'The intensity: 0 is dark, 1 is full. The light goes by its square, so 0.5 gives a quarter of the light, which the eye takes for about half.',
  }).pipe(Schema.optionalKey),
  focusDistance: FocusDistance.annotate({
    description: 'How far from the head the image in its beam is sharp, metres.',
  }).pipe(Schema.optionalKey),
  framing: Schema.Array(FramingBlade)
    .check(Schema.isMaxLength(FRAMING_BLADE_COUNT))
    .annotate({
      description: 'The framing blades that cut the beam to a shape, the top one first, then clockwise as the head looks down its beam. An empty list changes none.',
    })
    .pipe(Schema.optionalKey),
  framingRotation: FramingRotation.annotate({
    description: 'The turn of all four blades together, degrees.',
  }).pipe(Schema.optionalKey),
  heavyFrost: Level.annotate({
    description: 'The 5° frost, which turns the beam into a soft wash: 0 is out, 1 is fully in.',
  }).pipe(Schema.optionalKey),
  iris: Level.annotate({
    description: 'The iris: 0 is closed to its smallest, 1 is open.',
  }).pipe(Schema.optionalKey),
  lightFrost: Level.annotate({
    description: 'The 1° frost, which softens the beam’s edge: 0 is out, 1 is fully in.',
  }).pipe(Schema.optionalKey),
  magenta: Level.annotate({
    description: 'The magenta flag: 0 is out of the beam, 1 is fully in, which takes the green out.',
  }).pipe(Schema.optionalKey),
  moveSpeed: Level.annotate({
    description: 'How fast Pan and Tilt move to their targets, a share of the head’s fastest.',
  }).pipe(Schema.optionalKey),
  pan: PanDegrees.annotate({
    description: 'The turn about the base’s axis, degrees. 0 faces the audience, and 190 and -170 aim alike, a whole turn apart.',
  }).pipe(Schema.optionalKey),
  prism: Prism.annotate({
    description: 'The prism in the beam, which multiplies the image: three around the axis, or several in a row.',
  }).pipe(Schema.optionalKey),
  prismAngle: Degrees.annotate({
    description: 'The angle the prism rests at, degrees. A turn is 360.',
  }).pipe(Schema.optionalKey),
  prismSpeed: PrismRotationSpeed.annotate({
    description: 'The prism’s rotation, degrees a second. 0 holds its angle.',
  }).pipe(Schema.optionalKey),
  rotatingGobo: RotatingGoboSlot.annotate({
    description: 'The rotating gobo wheel’s slot: 0 open, 1 tangle, 2 slashes, 3 leaves, 4 grain, 5 shards, 6 water glass.',
  }).pipe(Schema.optionalKey),
  rotatingGoboAngle: Degrees.annotate({
    description: 'The angle the rotating gobo rests at, degrees. A turn is 360.',
  }).pipe(Schema.optionalKey),
  rotatingGoboSpeed: GoboRotationSpeed.annotate({
    description: 'The rotating gobo’s rotation, degrees a second. 0 holds its angle.',
  }).pipe(Schema.optionalKey),
  shutter: Level.annotate({
    description: 'How far the Shutter is open: 0 is closed, 1 is open.',
  }).pipe(Schema.optionalKey),
  shutterMode: ShutterMode.annotate({
    description: 'How the Shutter moves.',
  }).pipe(Schema.optionalKey),
  staticGobo: StaticGoboSlot.annotate({
    description: 'The static gobo wheel’s slot: 0 open, 1 three rings, 2 dash ring, 3 dots, 4 blades, 5 stars, 6 gravel. A fraction stands between two gobos.',
  }).pipe(Schema.optionalKey),
  staticGoboSpeed: GoboWheelSpeed.annotate({
    description: 'The static gobo wheel’s own rotation, slots a second. 0 holds its slot.',
  }).pipe(Schema.optionalKey),
  strobeRate: StrobeRate.annotate({
    description: 'Flashes a second, for every Shutter mode but `Steady`.',
  }).pipe(Schema.optionalKey),
  tilt: TiltDegrees.annotate({
    description: 'The angle away from the base’s axis, degrees. 0 points straight out of the base (up when it stands, down when it hangs) and 90 is level. The head stops at 135.',
  }).pipe(Schema.optionalKey),
  yellow: Level.annotate({
    description: 'The yellow flag: 0 is out of the beam, 1 is fully in, which takes the blue out.',
  }).pipe(Schema.optionalKey),
  zoom: BeamDegrees.annotate({
    description: 'The full angle of the beam, degrees.',
  }).pipe(Schema.optionalKey),
});

/**
 * A moving head's channels to program.
 */
export type FixtureParameters = typeof FixtureParameters.Type;
