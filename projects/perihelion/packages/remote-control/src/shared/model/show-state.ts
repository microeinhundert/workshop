// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { ShowSeconds, TrackIndex } from '#src/shared/model/show-measures.ts';
import { MusicId, ScoreId, TrackId } from '#src/shared/model/track-ids.ts';

/**
 * What the stage says of one Track of its Show. A field is left out where there is nothing to say.
 */
export const ShowTrackState = Schema.Struct({
  failure: Schema.String.annotate({
    description: 'Why it could not be made ready as its turn came near, in a sentence. The Show leaves it out.',
  }).pipe(Schema.optionalKey),
  // The bars of a Score before the sound count to it, so it may be longer than a Track alone may be.
  lengthSeconds: ShowSeconds.annotate({
    description: 'How long it plays, seconds.',
  }),
  music: MusicId.annotate({
    description: 'The ID of its music.',
  }).pipe(Schema.optionalKey),
  pauseSeconds: ShowSeconds.annotate({
    description: 'How long the pause after it is, seconds. 0 where the next Track starts as this one ends.',
  }),
  score: ScoreId.annotate({
    description: 'The ID of the Score that plays over it. Left out where the built-in Show does.',
  }).pipe(Schema.optionalKey),
  startSeconds: ShowSeconds.annotate({
    description: 'When it starts in the whole Show, seconds.',
  }),
  track: TrackId.annotate({
    description: 'The ID of the Track.',
  }),
});

/**
 * What the stage says of one Track of its Show.
 */
export type ShowTrackState = typeof ShowTrackState.Type;

/**
 * Which Tracks the stage plays its Show to, which of them plays and which comes next. It changes
 * with the list and from Track to Track; the moment in the Show is `showSeconds` of the state.
 */
export const ShowState = Schema.Struct({
  failure: Schema.String.annotate({
    description: 'Why the list that was asked for last was not taken, in a sentence. What played before it plays on.',
  }).pipe(Schema.optionalKey),
  isLoading: Schema.Boolean.annotate({
    description: 'Whether the Stage reads how long the Tracks of a new list are, or makes its first Track ready.',
  }),
  isNextReady: Schema.Boolean.annotate({
    description: 'Whether the next Track is ready to play. If it still is not when its turn comes, the pause goes on until it is.',
  }),
  jumpingToIndex: TrackIndex.annotate({
    description: 'The Track that was jumped to and is being made ready. What plays goes on until then.',
  }).pipe(Schema.optionalKey),
  nextIndex: TrackIndex.annotate({
    description: 'The Track that comes next, without those that failed. Left out where the Show ends with the one that plays.',
  }).pipe(Schema.optionalKey),
  trackIndex: TrackIndex.annotate({
    description: 'The Track that plays, or that the pause comes after, counted from 0. Left out while the built-in Show plays without one.',
  }).pipe(Schema.optionalKey),
  tracks: Schema.Array(ShowTrackState)
    .annotate({
      description: 'The Tracks in the order they play. Left out while the built-in Show plays without one.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * Which Tracks the stage plays its Show to, and which of them plays.
 */
export type ShowState = typeof ShowState.Type;
