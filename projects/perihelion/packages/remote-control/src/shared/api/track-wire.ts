import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { ShowLoad, ShowTrack, tracksOf } from '#src/shared/model/show-load.ts';
import { ShowSeconds, TrackIndex } from '#src/shared/model/show-measures.ts';
import { ShowState, ShowTrackState } from '#src/shared/model/show-state.ts';
import { MusicId, ScoreId } from '#src/shared/model/track-ids.ts';
import { TrackLoad } from '#src/shared/model/track-load.ts';
import { TrackState } from '#src/shared/model/track-state.ts';

/**
 * `FPerihelionTrackLoad`, the command of `LoadTrack`.
 */
export const WireTrackLoad = TrackLoad.mapFields(
  Struct.evolve({
    music: Function.constant(deskOptional('Music', MusicId)),
    score: Function.constant(deskOptional('Score', ScoreId)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    music: 'Music',
    score: 'Score',
    track: 'Track',
  }),
);

/**
 * `FPerihelionShowTrack`, an entry of the list of `LoadShow`.
 */
const WireShowTrack = ShowTrack.mapFields(
  Struct.evolve({
    music: Function.constant(deskOptional('Music', MusicId)),
    pauseSeconds: Function.constant(deskOptional('PauseSeconds', ShowSeconds)),
    score: Function.constant(deskOptional('Score', ScoreId)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    music: 'Music',
    pauseSeconds: 'PauseSeconds',
    score: 'Score',
    track: 'Track',
  }),
);

/**
 * `FPerihelionShowLoad`, the command of `LoadShow`.
 */
export const WireShowLoad = ShowLoad.mapFields(
  Struct.evolve({
    tracks: Function.constant(tracksOf(WireShowTrack)),
  }),
).pipe(
  Schema.encodeKeys({
    tracks: 'Tracks',
  }),
);

/**
 * `FPerihelionShowTrackState`, whose texts the stage leaves empty where there is nothing to say.
 */
const WireShowTrackState = ShowTrackState.pipe(
  Schema.encodeKeys({
    failure: 'Failure',
    lengthSeconds: 'LengthSeconds',
    music: 'Music',
    pauseSeconds: 'PauseSeconds',
    score: 'Score',
    startSeconds: 'StartSeconds',
    track: 'Track',
  }),
);

/**
 * `FPerihelionShowState`, its places in the list each a `TOptional`.
 */
export const WireShowState = ShowState.mapFields(
  Struct.evolve({
    jumpingToIndex: Function.constant(deskOptional('JumpingToIndex', TrackIndex)),
    nextIndex: Function.constant(deskOptional('NextIndex', TrackIndex)),
    trackIndex: Function.constant(deskOptional('TrackIndex', TrackIndex)),
    tracks: Function.constant(Schema.optionalKey(Schema.Array(WireShowTrackState))),
  }),
).pipe(
  Schema.encodeKeys({
    failure: 'Failure',
    isLoading: 'bIsLoading',
    isNextReady: 'bIsNextReady',
    jumpingToIndex: 'JumpingToIndex',
    nextIndex: 'NextIndex',
    trackIndex: 'TrackIndex',
    tracks: 'Tracks',
  }),
);

/**
 * `FPerihelionTrackState`, whose texts the stage leaves empty where there is nothing to say.
 */
export const WireTrackState = TrackState.pipe(
  Schema.encodeKeys({
    failed: 'Failed',
    failedScore: 'FailedScore',
    failure: 'Failure',
    fetching: 'Fetching',
    fetchingScore: 'FetchingScore',
    loaded: 'Loaded',
    music: 'Music',
    score: 'Score',
  }),
);
