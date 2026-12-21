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
 * One framing blade to program, each field left out where it is not programmed: how far it is pushed into the beam,
 * 0 (out) to 1 (past the centre), and its angle against its own edge of the gate.
 */
export const FramingBlade = Schema.Struct({
  angle: Schema.optionalKey(BladeAngle),
  insertion: Schema.optionalKey(Level),
});

/**
 * One framing blade to program.
 */
export type FramingBlade = typeof FramingBlade.Type;

/**
 * A moving head's channels to program, each left out where it is not programmed:
 *
 * - its position: pan and tilt in degrees, and how fast they move, 0 to 1 of the head's fastest;
 * - its light: the dimmer and the shutter from 0 to 1, how the shutter runs and the strobe rate;
 * - its colour: the cyan, magenta and yellow flags and the colour temperature correction from 0 to 1, the colour
 *   wheel's slot, or a colour the stage turns into flags (a flag set beside it wins);
 * - its beam: the zoom as the beam's full angle, the focus distance, the iris, the light and the heavy frost;
 * - its image: the rotating gobo's slot, index angle and rotation, the static gobo wheel's position and rotation, the
 *   animation wheel's insertion and rotation, the prism with its index angle and rotation;
 * - its framing: up to four blades, clockwise from the top, and the module's rotation.
 */
export const FixtureParameters = Schema.Struct({
  animationWheel: Schema.optionalKey(Level),
  animationWheelSpeed: Schema.optionalKey(AnimationRotationSpeed),
  color: Schema.optionalKey(LightColour),
  colorWheel: Schema.optionalKey(ColourWheelSlot),
  cto: Schema.optionalKey(Level),
  cyan: Schema.optionalKey(Level),
  dimmer: Schema.optionalKey(Level),
  focusDistance: Schema.optionalKey(FocusDistance),
  framing: Schema.optionalKey(Schema.Array(FramingBlade).check(Schema.isMaxLength(FRAMING_BLADE_COUNT))),
  framingRotation: Schema.optionalKey(FramingRotation),
  heavyFrost: Schema.optionalKey(Level),
  iris: Schema.optionalKey(Level),
  lightFrost: Schema.optionalKey(Level),
  magenta: Schema.optionalKey(Level),
  moveSpeed: Schema.optionalKey(Level),
  pan: Schema.optionalKey(PanDegrees),
  prism: Schema.optionalKey(Prism),
  prismAngle: Schema.optionalKey(Degrees),
  prismSpeed: Schema.optionalKey(PrismRotationSpeed),
  rotatingGobo: Schema.optionalKey(RotatingGoboSlot),
  rotatingGoboAngle: Schema.optionalKey(Degrees),
  rotatingGoboSpeed: Schema.optionalKey(GoboRotationSpeed),
  shutter: Schema.optionalKey(Level),
  shutterMode: Schema.optionalKey(ShutterMode),
  staticGobo: Schema.optionalKey(StaticGoboSlot),
  staticGoboSpeed: Schema.optionalKey(GoboWheelSpeed),
  strobeRate: Schema.optionalKey(StrobeRate),
  tilt: Schema.optionalKey(TiltDegrees),
  yellow: Schema.optionalKey(Level),
  zoom: Schema.optionalKey(BeamDegrees),
});

/**
 * A moving head's channels to program.
 */
export type FixtureParameters = typeof FixtureParameters.Type;
