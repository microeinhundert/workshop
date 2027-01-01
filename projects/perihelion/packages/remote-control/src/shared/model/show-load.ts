// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { MOST_TRACKS } from '#src/shared/model/show-limits.ts';
import { ShowSeconds } from '#src/shared/model/show-measures.ts';
import { MusicId, ScoreId, TrackId } from '#src/shared/model/track-ids.ts';
import { musicRefusal } from '#src/shared/model/track-load.ts';

/**
 * One Track of a Show to several, with the Score over it and the pause after it.
 */
export const ShowTrack = Schema.Struct({
  music: MusicId.annotate({
    description: 'The ID of the Track’s music: the SHA-256 of its document. A Score needs it, since it says when each beat falls.',
  }).pipe(Schema.optionalKey),
  pauseSeconds: ShowSeconds.annotate({
    description: 'How long the Stage waits in the dark and in silence after this Track, seconds. Left out, or 0, the next Track starts exactly where this one ends. A pause after the last Track is not played, and the Show’s length leaves it out.',
  }).pipe(Schema.optionalKey),
  score: ScoreId.annotate({
    description: 'The ID of the Score to play over the Track: the SHA-256 of its document. Without one the built-in Show plays.',
  }).pipe(Schema.optionalKey),
  track: TrackId.annotate({
    description: 'The ID of the Track: the SHA-256 of its sound, in 64 digits from 0 to 9 and a to f. The Stage takes no path and no address.',
  }),
}).check(Schema.makeFilter(musicRefusal));

/**
 * One Track of a Show to several.
 */
export type ShowTrack = typeof ShowTrack.Type;

/**
 * The list of a Show's Tracks, by the schema of one: 1 to {@link MOST_TRACKS}.
 */
export const tracksOf = <Track extends Schema.Top>(track: Track) => {
  return Schema.Array(track).check(Schema.isMinLength(1), Schema.isMaxLength(MOST_TRACKS));
};

/**
 * Which Tracks the Stage plays the Show to, one after the other (`loadShow`): the whole list each time.
 */
export const ShowLoad = Schema.Struct({
  tracks: tracksOf(ShowTrack).annotate({
    description: 'The Tracks in the order they play. With the pauses between them they last 90 minutes, 5400 seconds, at most. The same Track may stand in the list more than once.',
  }),
});

/**
 * Which Tracks the Stage plays the Show to.
 */
export type ShowLoad = typeof ShowLoad.Type;
