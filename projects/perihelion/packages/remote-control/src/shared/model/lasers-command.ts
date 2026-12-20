import { Schema } from 'effect';

import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';

/**
 * How many laser projectors the Rig carries, 0 to 5: the low pair, the wing pair and the upper pair, each left before
 * right.
 */
export const LASER_COUNT = 6;

/**
 * The fan a laser projector draws, each pair in its own shape.
 */
export const LaserPattern = Schema.Literals(['sway', 'comb', 'tunnel', 'ladder']);

/**
 * The laser look an answer Cue calls: a sheet over the audience from the wing pair, the upper pair split in two fans,
 * none, or an orbit traced by the low pair.
 */
export const LaserCue = Schema.Literals(['sheet', 'split', 'off', 'orbit']);

/**
 * A laser projector's look to program, each field left out where it is not programmed: its pattern and the pattern's
 * movement in degrees, its colour and output level, and whether the answer Cue's look runs on it, how far it has taken
 * over, which look and that look's movement in degrees.
 */
export const LaserParameters = Schema.Struct({
  color: Schema.optionalKey(LightColour),
  cue: Schema.optionalKey(LaserCue),
  cueLevel: Schema.optionalKey(Level),
  cuePhase: Schema.optionalKey(Degrees),
  isCued: Schema.optionalKey(Schema.Boolean),
  level: Schema.optionalKey(Level),
  pattern: Schema.optionalKey(LaserPattern),
  phase: Schema.optionalKey(Degrees),
});

/**
 * A laser projector's look to program.
 */
export type LaserParameters = typeof LaserParameters.Type;

/**
 * A laser projector, 0 to 5: the low pair, the wing pair and the upper pair, each left before right.
 */
export const LaserIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: LASER_COUNT - 1,
    minimum: 0,
  }),
).pipe(Schema.brand('LaserIndex'));

/**
 * A laser projector to program and with what.
 */
export const LaserEntry = Schema.Struct({
  index: LaserIndex,
  parameters: LaserParameters,
});

/**
 * What to program on some or all laser projectors (`setLasers`), the entries applied in order.
 */
export const LasersCommand = Schema.Struct({
  lasers: Schema.Array(LaserEntry),
});

/**
 * What to program on some or all laser projectors.
 */
export type LasersCommand = typeof LasersCommand.Type;
