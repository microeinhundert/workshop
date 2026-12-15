import { SnapshotIdSchema, SnapshotSchema } from '@microeinhundert/studio-image-search';
import { Array, Duration, Schema, Struct } from 'effect';

import { DEFAULT_SNAPSHOT_QUERY, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The lowest rating a snapshot takes: poor.
 */
const MIN_RATING = 1;

/**
 * The highest rating a snapshot takes: ideal.
 */
export const MAX_RATING = 5;

/**
 * How suitable a person finds a snapshot for placing a person into it by hand: one (poor) to five (ideal).
 */
export const SnapshotRatingSchema = Schema.Int.check(
  Schema.isBetween({
    maximum: MAX_RATING,
    minimum: MIN_RATING,
  }),
);

/**
 * The ratings a person can give, lowest first.
 */
export const RATINGS: readonly number[] = Array.range(MIN_RATING, MAX_RATING);

/**
 * What a rating's control is called: the rating of the highest one.
 */
export const ratingLabel = (rating: number) => {
  return `Rate ${rating} of ${MAX_RATING}`;
};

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
 * The most favorites a person keeps, which the favorites view lists in full: saving a new one past it is refused.
 */
export const MAX_FAVORITES = 500;

/**
 * The most rejected snapshots a person keeps: rejecting another snapshot past it is refused. Taken-back ones are not
 * counted; the rows of taken-back rejections, those of the last day, are held to the same number: taking back the
 * rejection of another snapshot past it keeps no row, which answers the snapshot as not rejected. The rows only let an
 * earlier press that is saved late lose to the undo, and a day forgets them (`UNDONE_REJECTION_KEPT`): a press queued
 * offline for longer than that arrives after its undo row was purged and brings the rejection back, since the
 * server's clamp of a stamp (`pressedBy`) touches only stamps in the future.
 */
export const MAX_REJECTIONS = 2000;

/**
 * How long a rejection that was taken back is kept, so that an earlier press saved after it still loses to it.
 */
export const UNDONE_REJECTION_KEPT = Duration.days(1);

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
 * What a press of a favorite control chooses for a snapshot: its id, and the finder's record of it when it is chosen a
 * favorite, none when it is chosen no favorite.
 */
export const SnapshotFavoriteChoiceSchema = Schema.Struct({
  id: SnapshotIdSchema,
  snapshot: Schema.optionalKey(SnapshotSchema),
});

/**
 * What a press of a favorite control chooses, as {@link SnapshotFavoriteChoiceSchema} decodes it.
 */
export type SnapshotFavoriteChoice = typeof SnapshotFavoriteChoiceSchema.Type;

/**
 * What a request that names one snapshot takes: its id.
 */
export const SnapshotChoiceRequestSchema = Schema.Struct({
  id: SnapshotIdSchema,
});

/**
 * The rating and notes a person left on a snapshot, which they ask to be saved: the notes, and the rating, which they
 * may leave out.
 */
export const SnapshotAssessmentDraftSchema = Schema.Struct({
  notes: SnapshotNotesSchema,
  rating: Schema.optionalKey(SnapshotRatingSchema),
});

/**
 * The rating and notes a person left, as {@link SnapshotAssessmentDraftSchema} decodes them.
 */
export type SnapshotAssessmentDraft = typeof SnapshotAssessmentDraftSchema.Type;

/**
 * What saving a person's rating and notes takes: the snapshot's id, the notes and the rating, which a person may leave
 * out.
 */
export const SnapshotAssessmentSchema = Schema.Struct({
  id: SnapshotIdSchema,
  ...SnapshotAssessmentDraftSchema.fields,
});

/**
 * A person's rating and notes of a snapshot, as {@link SnapshotAssessmentSchema} decodes them.
 */
export type SnapshotAssessment = typeof SnapshotAssessmentSchema.Type;

/**
 * What a press to reject a snapshot, or to take its rejection back, chooses: the snapshot's id, whether it is rejected
 * and the time of the press, by which the later press wins.
 */
export const SnapshotRejectionChoiceSchema = Schema.Struct({
  chosenAt: Schema.DateTimeUtcFromString,
  id: SnapshotIdSchema,
  isRejected: Schema.Boolean,
});

/**
 * What a save of a rejection answers: the snapshot's id and whether it is rejected, as the save left it.
 */
export const SnapshotRejectionStateSchema = SnapshotRejectionChoiceSchema.mapFields(Struct.omit(['chosenAt']));

/**
 * What a press to reject a snapshot chooses, as {@link SnapshotRejectionChoiceSchema} decodes it.
 */
export type SnapshotRejectionChoice = typeof SnapshotRejectionChoiceSchema.Type;

/**
 * How the last save of a rating and notes stands, for the assessment of the snapshot it was for: whether it is still
 * running, and why it failed, if it did.
 */
export const SnapshotAssessmentStatusSchema = Schema.Struct({
  failure: Schema.Option(Schema.String),
  isSaving: Schema.Boolean,
});

/**
 * How the last save of a rating and notes stands, as {@link SnapshotAssessmentStatusSchema} decodes it.
 */
export type SnapshotAssessmentStatus = typeof SnapshotAssessmentStatusSchema.Type;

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
