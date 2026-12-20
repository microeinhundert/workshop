import { Schema } from 'effect';

/**
 * A level of one channel of a light's colour: linear, zero or more, above 1 where the light is brighter than white.
 */
const ChannelLevel = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

/**
 * A light's colour in linear RGB, as the original's colours are once three.js has converted them from sRGB.
 */
export const LightColour = Schema.Struct({
  blue: ChannelLevel,
  green: ChannelLevel,
  red: ChannelLevel,
});

/**
 * A light's colour in linear RGB.
 */
export type LightColour = typeof LightColour.Type;
