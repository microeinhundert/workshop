import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '@studio/image-search/shared/model/snapshot.ts';
import { Schema, Struct } from 'effect';

import { DEFAULT_SNAPSHOT_QUERY, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * How suitable a person finds a snapshot for placing a person into it by hand: one (poor) to five (ideal).
 */
export const SnapshotRatingSchema = Schema.Int.check(
  Schema.isBetween({
    maximum: 5,
    minimum: 1,
  }),
);

/**
 * The most characters of notes kept with a favorite.
 */
export const MAX_NOTES_LENGTH = 2000;

/**
 * A person's free notes on a snapshot, at most {@link MAX_NOTES_LENGTH} characters.
 */
export const SnapshotNotesSchema = Schema.String.check(
  Schema.isMaxLength(MAX_NOTES_LENGTH, {
    message: `Notes are at most ${MAX_NOTES_LENGTH} characters`,
  }),
);

/**
 * The most favorites the favorites view lists.
 */
export const MAX_LISTED_FAVORITES = 500;

/**
 * A snapshot a person saved: the finder's own record of it, which holds the attribution (creator, licence and the
 * provider's page) and the thumbnail's address but no bytes, the time its licence was checked (when it was saved from
 * the search that showed it), the person's rating and notes, and when it was first saved.
 */
export const SnapshotFavoriteSchema = Schema.Struct({
  licenceCheckedAt: Schema.DateTimeUtcFromString,
  notes: SnapshotNotesSchema,
  rating: Schema.optionalKey(SnapshotRatingSchema),
  savedAt: Schema.DateTimeUtcFromString,
  snapshot: SnapshotSchema,
});

/**
 * A saved snapshot, as {@link SnapshotFavoriteSchema} decodes it.
 */
export type SnapshotFavorite = typeof SnapshotFavoriteSchema.Type;

/**
 * The saved snapshots, newest first.
 */
export const SnapshotFavoritesSchema = Schema.Struct({
  favorites: Schema.Array(SnapshotFavoriteSchema),
});

/**
 * What saving a snapshot as a favorite takes: the finder's record of it.
 */
export const SnapshotFavoriteRequestSchema = Schema.Struct({
  snapshot: SnapshotSchema,
});

/**
 * What a request that names one snapshot takes: its id.
 */
export const SnapshotChoiceRequestSchema = Schema.Struct({
  id: SnapshotIdSchema,
});

/**
 * What saving a person's rating and notes takes: the snapshot's id, the notes and the rating, which a person may leave
 * out.
 */
export const SnapshotAssessmentSchema = Schema.Struct({
  id: SnapshotIdSchema,
  notes: SnapshotNotesSchema,
  rating: Schema.optionalKey(SnapshotRatingSchema),
});

/**
 * A person's rating and notes of a snapshot, as {@link SnapshotAssessmentSchema} decodes them.
 */
export type SnapshotAssessment = typeof SnapshotAssessmentSchema.Type;

/**
 * The snapshots a person rejected.
 */
export const SnapshotRejectionsSchema = Schema.Struct({
  ids: Schema.Array(SnapshotIdSchema),
});

/**
 * The filters a person keeps as their search defaults: every filter of the address but the free text, which belongs to
 * one search. A filter left out decodes to its default.
 */
export const SnapshotPreferencesSchema = Schema.Struct(Struct.omit(SnapshotQuerySchema.fields, ['text']));

/**
 * The search defaults, as {@link SnapshotPreferencesSchema} decodes them.
 */
export type SnapshotPreferences = typeof SnapshotPreferencesSchema.Type;

/**
 * The search defaults of a person who saved none: every filter at its default.
 */
export const DEFAULT_SNAPSHOT_PREFERENCES: SnapshotPreferences = Struct.omit(DEFAULT_SNAPSHOT_QUERY, ['text']);
