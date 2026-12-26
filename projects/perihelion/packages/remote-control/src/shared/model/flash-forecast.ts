import { Schema } from 'effect';

/**
 * What the stage expects of the limit on flicker in the five seconds ahead, for all lights of the room together:
 * whether it leaves out a flash, or that the stage is still looking.
 */
export const FlashForecast = Schema.Literals(['looking', 'none-held-back', 'some-held-back']);

/**
 * What the stage expects of the limit on flicker in the five seconds ahead.
 */
export type FlashForecast = typeof FlashForecast.Type;
