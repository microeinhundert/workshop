import { Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';

/**
 * A colour in linear RGB, each channel 0 to 1, as the stage takes every colour (its alpha is always 1).
 */
export const LightColour = Schema.Struct({
  blue: Level,
  green: Level,
  red: Level,
});

/**
 * A colour in linear RGB.
 */
export type LightColour = typeof LightColour.Type;
