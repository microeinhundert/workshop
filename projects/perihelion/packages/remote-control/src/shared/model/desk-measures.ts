// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { between } from '#src/shared/model/measure-range.ts';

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
