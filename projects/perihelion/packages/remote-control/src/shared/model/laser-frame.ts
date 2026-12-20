import { Schema } from 'effect';

import { LightColour } from '#src/shared/model/light-colour.ts';
import { NonNegative } from '#src/shared/model/show-measures.ts';

/**
 * How many laser projectors the Rig carries: three banks, one on each side.
 */
export const LASER_APERTURE_COUNT = 6;

/**
 * One laser projector's look for a frame: which of the {@link LASER_APERTURE_COUNT} it is, its colour and its level,
 * 0 for dark.
 */
export const LaserAperture = Schema.Struct({
  colour: LightColour,
  index: Schema.Int.check(
    Schema.isBetween({
      maximum: LASER_APERTURE_COUNT - 1,
      minimum: 0,
    }),
  ),
  level: NonNegative,
});

/**
 * One laser projector's look for a frame.
 */
export type LaserAperture = typeof LaserAperture.Type;

/**
 * The look of some or all laser projectors for one frame (`SetLasers`), sent in one call; a projector left out keeps
 * its look.
 */
export const LaserFrame = Schema.Struct({
  apertures: Schema.Array(LaserAperture),
});

/**
 * The look of some or all laser projectors for one frame.
 */
export type LaserFrame = typeof LaserFrame.Type;
