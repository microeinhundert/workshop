// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { MusicId, TrackId } from '#src/shared/model/track-ids.ts';

/**
 * Which Track the stage has loaded, which one it is fetching and why the last one failed. Each field is left out
 * where there is none: a stage that plays its built-in Show and was never asked for a Track reports none of them.
 */
export const TrackState = Schema.Struct({
  failed: TrackId.annotate({
    description: 'The Track that was asked for last and could not be loaded. What played before it plays on.',
  }).pipe(Schema.optionalKey),
  failure: Schema.String.annotate({
    description: 'Why it could not be loaded, in a sentence.',
  }).pipe(Schema.optionalKey),
  fetching: TrackId.annotate({
    description: 'The Track that is being fetched and made ready. What played before it plays until then.',
  }).pipe(Schema.optionalKey),
  loaded: TrackId.annotate({
    description: 'The Track the Show plays to.',
  }).pipe(Schema.optionalKey),
  music: MusicId.annotate({
    description: 'The music that was named with the loaded Track.',
  }).pipe(Schema.optionalKey),
});

/**
 * Which Track the stage has loaded, is fetching or could not load.
 */
export type TrackState = typeof TrackState.Type;
