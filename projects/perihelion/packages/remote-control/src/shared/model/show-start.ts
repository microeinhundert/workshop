// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Duration, Schema } from 'effect';

import { ContentHash } from '#src/shared/model/content-hash.ts';
import { between, upToComposedLength } from '#src/shared/model/measure-range.ts';

/**
 * How long the Opening lasts: 14 bars at 128 BPM, 26.25 seconds, whatever the rate the Show plays at.
 */
export const OPENING_LENGTH = Duration.millis(26_250);

/**
 * The most characters of an artist's name the stage takes for the LED wall.
 */
export const LONGEST_ARTIST_NAME = 120;

/**
 * An artist's name as the LED wall shows it, 1 to 120 characters in any script once it is composed, of which one at
 * least is to be seen: neither white space nor a control, nor one that shows nothing by itself, as a joiner does.
 */
export const ArtistName = Schema.String.check(
  upToComposedLength(LONGEST_ARTIST_NAME),
  Schema.isPattern(/[^\p{White_Space}\p{Cc}\p{Default_Ignorable_Code_Point}]/u, {
    expected: 'something to see, not only white space or characters that show nothing by themselves',
  }),
).pipe(Schema.brand('ArtistName'));

/**
 * An artist's name as the LED wall shows it.
 */
export type ArtistName = typeof ArtistName.Type;

/**
 * What an announcement is asked for by: a SHA-256 in 64 small hexadecimal
 * digits. The stage takes the ID and never a path or an address.
 */
export const AnnouncementId = ContentHash.pipe(Schema.brand('AnnouncementId'));

/**
 * What an announcement is asked for by.
 */
export type AnnouncementId = typeof AnnouncementId.Type;

/**
 * What the Stage plays: the Show, the Opening before it, nothing in a pause between two
 * of its Tracks, or nothing any more once the Show has ended with its last.
 */
export const ShowPhase = Schema.Literals(['opening', 'show', 'pause', 'over']);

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
 * How the Show starts from its beginning (`startShow`): with the Opening before it or
 * on its first beat, whose name the Opening shows and which announcement goes with it.
 * A field's `default` is what the stage takes where a request leaves the field out.
 */
export const ShowStart = Schema.Struct({
  announcement: AnnouncementId.annotate({
    description: 'The ID of the announcement that goes with the Opening, as the Launcher gives it. The Stage takes no path and no address. Left out, there is none.',
  }).pipe(Schema.optionalKey),
  artist: ArtistName.annotate({
    description:
      'Whose name the Opening shows on the LED wall, as it is written there. Left out, the wall shows the Stage’s own name, PERIHELION. A name needs at least one character that can be seen. An accent counts with its letter, however the name writes it.',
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
