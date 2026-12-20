import { Duration, Schema } from 'effect';

/**
 * How long the original's Score lasts before it loops: 90 seconds, 192 beats at 128 BPM.
 */
export const SHOW_LENGTH = Duration.seconds(90);

/**
 * How many Acts the Score has, numbered from 0.
 */
export const ACT_COUNT = 6;

/**
 * A finite amount of zero or more: a length, a power, a rate.
 */
export const NonNegative = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

/**
 * A share from 0 to 1: a mix, an envelope, a level the original keeps in that range.
 */
export const UnitInterval = Schema.Finite.check(
  Schema.isBetween({
    maximum: 1,
    minimum: 0,
  }),
);

/**
 * A moment of the Score in seconds, from its start up to the loop at {@link SHOW_LENGTH}.
 */
export const ShowSeconds = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThan(Duration.toSeconds(SHOW_LENGTH)));

/**
 * An Act of the Score, 0 to 5.
 */
export const ActIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: ACT_COUNT - 1,
    minimum: 0,
  }),
);
