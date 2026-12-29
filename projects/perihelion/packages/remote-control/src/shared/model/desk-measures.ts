// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { atLeast, between } from '#src/shared/model/measure-range.ts';

/**
 * A level from 0 (none, dark, closed) to 1 (full, open): a dimmer, a shutter, an output, how far a Cue has taken over.
 */
export const Level = Schema.Finite.check(between(0, 1)).pipe(Schema.brand('Level'));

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
 * A truss's tilt, degrees about the stage plan's z axis, -45 to 45: positive raises its end on the audience's right.
 */
export const TrussTiltDegrees = Schema.Finite.check(between(-45, 45)).pipe(Schema.brand('TrussTiltDegrees'));

/**
 * The tilt added to a View, degrees, -75 to 70: positive looks up.
 */
export const PitchDegrees = Schema.Finite.check(between(-75, 70)).pipe(Schema.brand('PitchDegrees'));

/**
 * A View's zoom, 1 to 7: it multiplies the lens's focal length, so 2 shows half the height of the View.
 */
export const ViewZoom = Schema.Finite.check(between(1, 7)).pipe(Schema.brand('ViewZoom'));

/**
 * A truss's height, metres from the hall floor to its centre, 0 to 30.
 */
export const TrussHeight = Schema.Finite.check(between(0, 30)).pipe(Schema.brand('TrussHeight'));

/**
 * Which CO2 jets blast, bit j for jet j, 0 to 63: jets 0 to 2 on
 * the audience's left from the centre out, 3 to 5 on the right.
 */
export const JetMask = Schema.Int.check(between(0, 63)).pipe(Schema.brand('JetMask'));

/**
 * How many pieces of confetti the cannons throw together, 0 to a million.
 */
export const ConfettiPieces = Schema.Int.check(between(0, 1_000_000)).pipe(Schema.brand('ConfettiPieces'));

/**
 * A number of flashes of the room, 0 or more.
 */
export const FlashCount = Schema.Int.check(atLeast(0)).pipe(Schema.brand('FlashCount'));

/**
 * A number of the rig's moving heads, 0 or more.
 */
export const HeadCount = Schema.Int.check(atLeast(0)).pipe(Schema.brand('HeadCount'));
