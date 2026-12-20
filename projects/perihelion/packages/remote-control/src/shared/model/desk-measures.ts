import { Schema } from 'effect';

/**
 * A level from 0 (none, dark, closed) to 1 (full, open): a dimmer, a shutter, an output, how far a Cue has taken over.
 */
export const Level = Schema.Finite.check(
  Schema.isBetween({
    maximum: 1,
    minimum: 0,
  }),
).pipe(Schema.brand('Level'));

/**
 * A level from 0 to 1.
 */
export type Level = typeof Level.Type;

/**
 * An angle in degrees, any value: a turn added to a View, a laser pattern's movement.
 */
export const Degrees = Schema.Finite.pipe(Schema.brand('Degrees'));

/**
 * An angle in degrees.
 */
export type Degrees = typeof Degrees.Type;

/**
 * A Fixture's pan, degrees about its base's axis, -180 to 180: 0 faces the audience, positive turns toward the base's
 * +x.
 */
export const PanDegrees = Schema.Finite.check(
  Schema.isBetween({
    maximum: 180,
    minimum: -180,
  }),
).pipe(Schema.brand('PanDegrees'));

/**
 * A Fixture's tilt, degrees from its base's axis, 0 to 180: 0 points straight out of the base (up when upright, down
 * when hung), 90 level.
 */
export const TiltDegrees = Schema.Finite.check(
  Schema.isBetween({
    maximum: 180,
    minimum: 0,
  }),
).pipe(Schema.brand('TiltDegrees'));

/**
 * A beam's full angle, degrees, 0 to 90: a Fixture's zoom.
 */
export const BeamDegrees = Schema.Finite.check(
  Schema.isBetween({
    maximum: 90,
    minimum: 0,
  }),
).pipe(Schema.brand('BeamDegrees'));

/**
 * A truss's tilt, degrees about the stage plan's z axis, -45 to 45: positive raises its end on the audience's right.
 */
export const TrussTiltDegrees = Schema.Finite.check(
  Schema.isBetween({
    maximum: 45,
    minimum: -45,
  }),
).pipe(Schema.brand('TrussTiltDegrees'));

/**
 * The tilt added to a View, degrees, -75 to 70: positive looks up.
 */
export const PitchDegrees = Schema.Finite.check(
  Schema.isBetween({
    maximum: 70,
    minimum: -75,
  }),
).pipe(Schema.brand('PitchDegrees'));

/**
 * A View's zoom, 1 to 7: it multiplies the lens's focal length, so 2 shows half the height of the View.
 */
export const ViewZoom = Schema.Finite.check(
  Schema.isBetween({
    maximum: 7,
    minimum: 1,
  }),
).pipe(Schema.brand('ViewZoom'));

/**
 * A truss's height, metres from the hall floor to its centre, 0 to 30.
 */
export const TrussHeight = Schema.Finite.check(
  Schema.isBetween({
    maximum: 30,
    minimum: 0,
  }),
).pipe(Schema.brand('TrussHeight'));

/**
 * Which CO2 jets blast, bit j for jet j, 0 to 63: jets 0 to 2 on the audience's left from the centre out, 3 to 5 on the
 * right.
 */
export const JetMask = Schema.Int.check(
  Schema.isBetween({
    maximum: 63,
    minimum: 0,
  }),
).pipe(Schema.brand('JetMask'));
