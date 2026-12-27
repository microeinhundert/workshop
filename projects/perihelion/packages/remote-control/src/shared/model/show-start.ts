import { Duration, Schema } from 'effect';

import { between, upToLength } from '#src/shared/model/measure-range.ts';

/**
 * How long the Opening lasts: 14 bars at 128 BPM, 26.25 seconds, whatever the rate the Show plays at.
 */
export const OPENING_LENGTH = Duration.millis(26_250);

/**
 * The most characters of an artist's name the stage takes for the LED wall.
 */
export const LONGEST_ARTIST_NAME = 120;

/**
 * An artist's name as the LED wall shows it, 1 to 120 characters in any script.
 */
export const ArtistName = Schema.String.check(upToLength(LONGEST_ARTIST_NAME)).pipe(Schema.brand('ArtistName'));

/**
 * An artist's name as the LED wall shows it.
 */
export type ArtistName = typeof ArtistName.Type;

/**
 * What the Stage plays: the Show, or the Opening before it.
 */
export const ShowPhase = Schema.Literals(['opening', 'show']);

/**
 * What the Stage plays.
 */
export type ShowPhase = typeof ShowPhase.Type;

/**
 * How long the Opening still plays, seconds, 0 to its 26.25.
 */
export const OpeningSeconds = Schema.Finite.check(between(0, Duration.toSeconds(OPENING_LENGTH))).pipe(Schema.brand('OpeningSeconds'));

/**
 * How long the Opening still plays, in seconds.
 */
export type OpeningSeconds = typeof OpeningSeconds.Type;

/**
 * How the Show starts from its beginning (`startShow`): with the Opening before it or on its first beat, and whose name
 * the Opening shows. A field's `default` is what the stage takes where a request leaves the field out.
 */
export const ShowStart = Schema.Struct({
  artist: ArtistName.annotate({
    description: 'Whose name the Opening shows on the LED wall, as it is written there. Left out, the wall shows the Stage’s own name, PERIHELION. A name of white space alone counts as left out.',
  }).pipe(Schema.optionalKey),
  hasOpening: Schema.Boolean.annotate({
    default: true,
    description: 'Whether the Opening plays before the Show’s first beat. `false` starts the Show on that beat.',
  }),
});

/**
 * How the Show starts from its beginning.
 */
export type ShowStart = typeof ShowStart.Type;
