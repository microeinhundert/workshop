import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { MusicId } from '#src/shared/model/track-ids.ts';
import { TrackLoad } from '#src/shared/model/track-load.ts';
import { TrackState } from '#src/shared/model/track-state.ts';

/**
 * `FPerihelionTrackLoad`, the command of `LoadTrack`.
 */
export const WireTrackLoad = TrackLoad.mapFields(
  Struct.evolve({
    music: Function.constant(deskOptional('Music', MusicId)),
  }),
).pipe(
  Schema.encodeKeys({
    music: 'Music',
    track: 'Track',
  }),
);

/**
 * `FPerihelionTrackState`, whose texts the stage leaves empty where there is nothing to say.
 */
export const WireTrackState = TrackState.pipe(
  Schema.encodeKeys({
    failed: 'Failed',
    failure: 'Failure',
    fetching: 'Fetching',
    loaded: 'Loaded',
    music: 'Music',
  }),
);
