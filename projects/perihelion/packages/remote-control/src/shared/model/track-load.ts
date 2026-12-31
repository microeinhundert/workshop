// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { MusicId, TrackId } from '#src/shared/model/track-ids.ts';

/**
 * Which Track the Stage loads (`loadTrack`), by the IDs of its files. The stage takes no path and no address.
 */
export const TrackLoad = Schema.Struct({
  music: MusicId.annotate({
    description: 'The ID of the Track’s music: the SHA-256 of its document. The Stage repeats it in its state and does not read the document yet.',
  }).pipe(Schema.optionalKey),
  track: TrackId.annotate({
    description: 'The ID of the Track: the SHA-256 of its sound, in 64 digits from 0 to 9 and a to f. The Stage takes no path and no address.',
  }),
});

/**
 * Which Track the Stage loads.
 */
export type TrackLoad = typeof TrackLoad.Type;
