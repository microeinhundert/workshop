// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { ContentHash } from '#src/shared/model/content-hash.ts';

/**
 * What a Track is asked for by: the SHA-256 of its sound, in 64 small hexadecimal
 * digits. The music of a Track may be corrected and it stays the same Track.
 */
export const TrackId = ContentHash.pipe(Schema.brand('TrackId'));

/**
 * What a Track is asked for by.
 */
export type TrackId = typeof TrackId.Type;

/**
 * What the music of a Track is asked for by: the hash of its document.
 */
export const MusicId = ContentHash.pipe(Schema.brand('MusicId'));

/**
 * What the music of a Track is asked for by.
 */
export type MusicId = typeof MusicId.Type;

/**
 * What a Score is asked for by: the hash of its document.
 */
export const ScoreId = ContentHash.pipe(Schema.brand('ScoreId'));

/**
 * What a Score is asked for by.
 */
export type ScoreId = typeof ScoreId.Type;
