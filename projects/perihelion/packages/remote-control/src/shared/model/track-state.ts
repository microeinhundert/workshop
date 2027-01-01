// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { MusicId, ScoreId, TrackId } from '#src/shared/model/track-ids.ts';

/**
 * Which Track the stage plays with which Score, what it is fetching in its place
 * and why the last load failed. Each field is left out where there is none: a
 * stage that plays its built-in Show and was never asked for a Track reports none.
 */
export const TrackState = Schema.Struct({
  failed: TrackId.annotate({
    description: 'The Track that was asked for last and could not be loaded, or whose Score could not. What played before it plays on.',
  }).pipe(Schema.optionalKey),
  failedScore: ScoreId.annotate({
    description: 'The Score that was asked for with it.',
  }).pipe(Schema.optionalKey),
  failure: Schema.String.annotate({
    description: 'Why it could not be loaded, in a sentence. For a Score or its music it names the field that is wrong.',
  }).pipe(Schema.optionalKey),
  fetching: TrackId.annotate({
    description: 'The Track that is being fetched and made ready, or whose Score is. What played before it plays until then.',
  }).pipe(Schema.optionalKey),
  fetchingScore: ScoreId.annotate({
    description: 'The Score that is being fetched and made ready with it.',
  }).pipe(Schema.optionalKey),
  loaded: TrackId.annotate({
    description: 'The Track that plays, or that the pause comes after.',
  }).pipe(Schema.optionalKey),
  music: MusicId.annotate({
    description: 'The music that was named with the loaded Track.',
  }).pipe(Schema.optionalKey),
  score: ScoreId.annotate({
    description: 'The Score that plays over the loaded Track. Left out while the built-in Show does.',
  }).pipe(Schema.optionalKey),
});

/**
 * Which Track and Score the stage has loaded, is fetching or could not load.
 */
export type TrackState = typeof TrackState.Type;
