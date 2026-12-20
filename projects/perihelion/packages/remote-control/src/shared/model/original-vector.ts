import { Schema } from 'effect';

/**
 * A position or direction in the original's space: metres along its X, Y and Z axes, right-handed, +Y up, the
 * audience along +Z (ADR 0035), as the stage takes every value from outside.
 */
export const OriginalVector = Schema.Struct({
  alongX: Schema.Finite,
  alongY: Schema.Finite,
  alongZ: Schema.Finite,
});

/**
 * A position or direction in the original's space.
 */
export type OriginalVector = typeof OriginalVector.Type;
