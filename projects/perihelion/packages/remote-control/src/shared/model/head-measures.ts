// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { between } from '#src/shared/model/measure-range.ts';

/**
 * A moving head's pan, degrees about its base's axis, -270 to
 * 270: 0 faces the audience, positive turns toward the base's +x.
 */
export const PanDegrees = Schema.Finite.check(between(-270, 270)).pipe(Schema.brand('PanDegrees'));

/**
 * A moving head's pan, -270 to 270 degrees.
 */
export type PanDegrees = typeof PanDegrees.Type;

/**
 * A moving head's tilt, degrees from its base's axis, 0 to 180: 0 points straight out
 * of the base (up when upright, down when hung), 90 level; the head stops at 135.
 */
export const TiltDegrees = Schema.Finite.check(between(0, 180)).pipe(Schema.brand('TiltDegrees'));

/**
 * A moving head's tilt, 0 to 180 degrees.
 */
export type TiltDegrees = typeof TiltDegrees.Type;

/**
 * A moving head's zoom, the beam's full angle, 5 to 55 degrees.
 */
export const BeamDegrees = Schema.Finite.check(between(5, 55)).pipe(Schema.brand('BeamDegrees'));

/**
 * A moving head's zoom, 5 to 55 degrees.
 */
export type BeamDegrees = typeof BeamDegrees.Type;

/**
 * A moving head's strobe rate, flashes a second, 0 to its fastest, 20.
 */
export const StrobeRate = Schema.Finite.check(between(0, 20)).pipe(Schema.brand('StrobeRate'));

/**
 * A moving head's strobe rate, 0 to 20 flashes a second.
 */
export type StrobeRate = typeof StrobeRate.Type;

/**
 * The colour wheel's position in slots, 0 (open) to 5: a whole number a filter, a fraction a split of two neighbours.
 */
export const ColourWheelSlot = Schema.Finite.check(between(0, 5)).pipe(Schema.brand('ColourWheelSlot'));

/**
 * The colour wheel's position, 0 to 5 slots.
 */
export type ColourWheelSlot = typeof ColourWheelSlot.Type;

/**
 * The distance at which a moving head's projected image is sharp, 2 to 100 metres.
 */
export const FocusDistance = Schema.Finite.check(between(2, 100)).pipe(Schema.brand('FocusDistance'));

/**
 * The distance at which the image is sharp, 2 to 100 metres.
 */
export type FocusDistance = typeof FocusDistance.Type;

/**
 * The rotating gobo wheel's slot, a whole number from 0 (open) to 6.
 */
export const RotatingGoboSlot = Schema.Int.check(between(0, 6)).pipe(Schema.brand('RotatingGoboSlot'));

/**
 * The rotating gobo wheel's slot, 0 to 6.
 */
export type RotatingGoboSlot = typeof RotatingGoboSlot.Type;

/**
 * The static gobo wheel's position in slots, 0 (open) to 6, a fraction between two gobos.
 */
export const StaticGoboSlot = Schema.Finite.check(between(0, 6)).pipe(Schema.brand('StaticGoboSlot'));

/**
 * The static gobo wheel's position, 0 to 6 slots.
 */
export type StaticGoboSlot = typeof StaticGoboSlot.Type;

/**
 * The rotating gobo's rotation, degrees a second, -600 to 600; 0 holds its index angle.
 */
export const GoboRotationSpeed = Schema.Finite.check(between(-600, 600)).pipe(Schema.brand('GoboRotationSpeed'));

/**
 * The rotating gobo's rotation, -600 to 600 degrees a second.
 */
export type GoboRotationSpeed = typeof GoboRotationSpeed.Type;

/**
 * The static gobo wheel's own rotation, slots a second, -10 to 10; 0 holds its position.
 */
export const GoboWheelSpeed = Schema.Finite.check(between(-10, 10)).pipe(Schema.brand('GoboWheelSpeed'));

/**
 * The static gobo wheel's rotation, -10 to 10 slots a second.
 */
export type GoboWheelSpeed = typeof GoboWheelSpeed.Type;

/**
 * The animation wheel's rotation, degrees a second, -360 to 360.
 */
export const AnimationRotationSpeed = Schema.Finite.check(between(-360, 360)).pipe(Schema.brand('AnimationRotationSpeed'));

/**
 * The animation wheel's rotation, -360 to 360 degrees a second.
 */
export type AnimationRotationSpeed = typeof AnimationRotationSpeed.Type;

/**
 * The prism's rotation, degrees a second, -600 to 600; 0 holds its index angle.
 */
export const PrismRotationSpeed = Schema.Finite.check(between(-600, 600)).pipe(Schema.brand('PrismRotationSpeed'));

/**
 * The prism's rotation, -600 to 600 degrees a second.
 */
export type PrismRotationSpeed = typeof PrismRotationSpeed.Type;

/**
 * A framing blade's angle against its own edge of the gate, -30 to 30 degrees.
 */
export const BladeAngle = Schema.Finite.check(between(-30, 30)).pipe(Schema.brand('BladeAngle'));

/**
 * A framing blade's angle, -30 to 30 degrees.
 */
export type BladeAngle = typeof BladeAngle.Type;

/**
 * The whole framing module's rotation, -60 to 60 degrees.
 */
export const FramingRotation = Schema.Finite.check(between(-60, 60)).pipe(Schema.brand('FramingRotation'));

/**
 * The framing module's rotation, -60 to 60 degrees.
 */
export type FramingRotation = typeof FramingRotation.Type;
