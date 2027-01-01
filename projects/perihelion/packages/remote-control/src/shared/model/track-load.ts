// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Predicate, Schema } from 'effect';

import { MusicId, ScoreId, TrackId } from '#src/shared/model/track-ids.ts';

/**
 * What a load names beside its Track.
 */
interface Naming {
  readonly music?: MusicId;
  readonly score?: ScoreId;
}

/**
 * Whether a load names all its Score needs, or why not: the beats of
 * a Score lie on those of the music, so there is none without it.
 */
export const musicRefusal = ({ music, score }: Naming) => {
  if (Predicate.isUndefined(score) || Predicate.isNotUndefined(music)) {
    return true;
  }

  return {
    issue: 'a Score lies over the music of its Track, so it comes with the music',
    path: ['music'],
  };
};

/**
 * Which Track the Stage loads (`loadTrack`), and which Score it plays over it, by the IDs of
 * their files: a Show to this one Track. The stage takes no path and no address.
 */
export const TrackLoad = Schema.Struct({
  music: MusicId.annotate({
    description: 'The ID of the Track’s music: the SHA-256 of its document. A Score needs it, since it says when each beat falls. Without a Score the Stage only repeats it in its state.',
  }).pipe(Schema.optionalKey),
  score: ScoreId.annotate({
    description: 'The ID of the Score to play over the Track: the SHA-256 of its document. Without one the built-in Show plays. A changed Score has another ID: send it with the same Track, and the sound goes on.',
  }).pipe(Schema.optionalKey),
  track: TrackId.annotate({
    description: 'The ID of the Track: the SHA-256 of its sound, in 64 digits from 0 to 9 and a to f. The Stage takes no path and no address.',
  }),
}).check(Schema.makeFilter(musicRefusal));

/**
 * Which Track the Stage loads.
 */
export type TrackLoad = typeof TrackLoad.Type;
