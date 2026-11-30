import { type SnapshotId, SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { type Snapshot, SnapshotSchema } from '@studio/image-search/shared/model/snapshot.ts';
import { Array, DateTime, Effect, Function, Option, Predicate, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import type { SnapshotChoiceRepository } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import {
  DEFAULT_SNAPSHOT_PREFERENCES,
  MAX_LISTED_FAVORITES,
  type SnapshotAssessment,
  type SnapshotFavorite,
  SnapshotNotesSchema,
  type SnapshotPreferences,
  SnapshotPreferencesSchema,
  SnapshotRatingSchema,
} from '#src/features/snapshots/model/snapshot-choices.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';

/**
 * A saved snapshot's row: the finder's record decoded from its JSON column, the check and save times, and the rating
 * and notes, whose rating is null until a person rates.
 */
const FavoriteRowSchema = Schema.Struct({
  licenceCheckedAt: Schema.DateTimeUtcFromString,
  notes: SnapshotNotesSchema,
  rating: Schema.NullOr(SnapshotRatingSchema),
  savedAt: Schema.DateTimeUtcFromString,
  snapshot: Schema.fromJsonString(SnapshotSchema),
});

/**
 * What a favorite's save writes: the finder's record, and when its licence was checked, which is when it was saved.
 */
const FavoriteWriteSchema = Schema.Struct({
  checkedAt: Schema.DateTimeUtcFromString,
  id: SnapshotIdSchema,
  snapshot: Schema.fromJsonString(SnapshotSchema),
});

/**
 * What a rating's save writes: the snapshot's id, the rating, which may be none, and the notes.
 */
const AssessmentWriteSchema = Schema.Struct({
  id: SnapshotIdSchema,
  notes: SnapshotNotesSchema,
  rating: Schema.NullOr(SnapshotRatingSchema),
});

/**
 * A saved snapshot as its row reads: a rating that is none is left out.
 */
const favoriteOf = (row: typeof FavoriteRowSchema.Type): SnapshotFavorite => {
  const favorite = Struct.omit(row, ['rating']);

  if (Predicate.isNull(row.rating)) {
    return favorite;
  }

  return {
    ...favorite,
    rating: row.rating,
  };
};

/**
 * A row that holds only a snapshot id.
 */
const IdRowSchema = Schema.Struct({
  snapshotId: SnapshotIdSchema,
});

/**
 * A row that holds a user's saved search defaults as JSON.
 */
const PreferencesRowSchema = Schema.Struct({
  filters: Schema.fromJsonString(SnapshotPreferencesSchema),
});

/**
 * Encodes the search defaults as the JSON a row keeps them in.
 */
const encodeFilters = Schema.encodeEffect(PreferencesRowSchema.fields.filters);

/**
 * Keeps one user's snapshot choices in the `snapshot_favorites`, `snapshot_rejections` and `snapshot_preferences`
 * tables. Each write is one statement keyed by the user and the snapshot id, so it is idempotent and a repeated or
 * interrupted save leaves one consistent row: a favorite is an upsert that refreshes the record and the licence check
 * and keeps its first save time, its rating and its notes; a rejection is an insert that ignores a repeat.
 */
export class SqlSnapshotChoices implements SnapshotChoiceRepository {
  /**
   * Saves a rating and notes on a favorite, reading back the favorite, or none for a snapshot that is none.
   */
  readonly saveAssessment = findOneOption({
    execute: (write: typeof AssessmentWriteSchema.Encoded) => {
      return this.sql`UPDATE snapshot_favorites SET rating = ${write.rating}, notes = ${write.notes}
        WHERE user_id = ${this.userId} AND snapshot_id = ${write.id}
        RETURNING snapshot, licence_checked_at, rating, notes, saved_at`;
    },
    Request: AssessmentWriteSchema,
    Result: FavoriteRowSchema,
  });

  /**
   * Saves a rating and notes on a favorite, answering the favorite, or none for a snapshot that is none.
   */
  readonly assess = Effect.fn('SqlSnapshotChoices.assess')(
    {
      self: this,
    },
    function* ({ id, notes, rating }: SnapshotAssessment) {
      const saved = yield* this.saveAssessment({
        id,
        notes,
        rating: rating ?? null,
      });

      return Option.map(saved, favoriteOf);
    },
    Effect.mapError(failure),
  );

  /**
   * Saves a snapshot as a favorite, or refreshes the record and the licence check of one already saved.
   */
  readonly saveFavorite = findAll({
    execute: ({ checkedAt, id, snapshot }: typeof FavoriteWriteSchema.Encoded) => {
      return this.sql`INSERT INTO snapshot_favorites (user_id, snapshot_id, snapshot, licence_checked_at, saved_at)
        VALUES (${this.userId}, ${id}, ${snapshot}, ${checkedAt}, ${checkedAt})
        ON CONFLICT (user_id, snapshot_id) DO UPDATE SET snapshot = excluded.snapshot, licence_checked_at = excluded.licence_checked_at
        RETURNING snapshot_id`;
    },
    Request: FavoriteWriteSchema,
    Result: IdRowSchema,
  });

  /**
   * Saves a snapshot as a favorite; one already saved keeps its first save time, its rating and its notes.
   */
  readonly favorite = Effect.fn('SqlSnapshotChoices.favorite')(
    {
      self: this,
    },
    function* (snapshot: Snapshot, now: DateTime.Utc) {
      yield* this.saveFavorite({
        checkedAt: now,
        id: snapshot.id,
        snapshot,
      });
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the user's saved snapshots, newest first, up to the listing limit.
   */
  readonly favoriteRows = findAll({
    execute: () => {
      return this.sql`SELECT snapshot, licence_checked_at, rating, notes, saved_at FROM snapshot_favorites
        WHERE user_id = ${this.userId} ORDER BY saved_at DESC, snapshot_id DESC LIMIT ${MAX_LISTED_FAVORITES}`;
    },
    Request: Schema.Void,
    Result: FavoriteRowSchema,
  });

  /**
   * Reads the user's saved search defaults, none until they saved some.
   */
  readonly preferencesRow = findOneOption({
    execute: () => {
      return this.sql`SELECT filters FROM snapshot_preferences WHERE user_id = ${this.userId}`;
    },
    Request: Schema.Void,
    Result: PreferencesRowSchema,
  });

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Rejects a snapshot; one already rejected keeps its first rejection time.
   */
  readonly reject = Effect.fn('SqlSnapshotChoices.reject')(
    {
      self: this,
    },
    function* (id: SnapshotId, now: DateTime.Utc) {
      yield* this.sql`INSERT INTO snapshot_rejections (user_id, snapshot_id, rejected_at) VALUES (${this.userId}, ${id}, ${DateTime.formatIso(now)})
        ON CONFLICT (user_id, snapshot_id) DO NOTHING`;
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the user's rejected snapshot ids.
   */
  readonly rejectionRows = findAll({
    execute: () => {
      return this.sql`SELECT snapshot_id FROM snapshot_rejections WHERE user_id = ${this.userId} ORDER BY rejected_at DESC, snapshot_id`;
    },
    Request: Schema.Void,
    Result: IdRowSchema,
  });

  /**
   * Saves the search defaults of the user, replacing the ones saved before.
   */
  readonly savePreferences = Effect.fn('SqlSnapshotChoices.savePreferences')(
    {
      self: this,
    },
    function* (preferences: SnapshotPreferences, now: DateTime.Utc) {
      const filters = yield* encodeFilters(preferences);
      yield* this.sql`INSERT INTO snapshot_preferences (user_id, filters, saved_at) VALUES (${this.userId}, ${filters}, ${DateTime.formatIso(now)})
        ON CONFLICT (user_id) DO UPDATE SET filters = excluded.filters, saved_at = excluded.saved_at`;
    },
    Effect.mapError(failure),
  );

  /**
   * Takes a rejection back.
   */
  readonly undoRejection = Effect.fn('SqlSnapshotChoices.undoRejection')(
    {
      self: this,
    },
    function* (id: SnapshotId) {
      yield* this.sql`DELETE FROM snapshot_rejections WHERE user_id = ${this.userId} AND snapshot_id = ${id}`;
    },
    Effect.mapError(failure),
  );

  /**
   * Removes a favorite with its rating and notes.
   */
  readonly unfavorite = Effect.fn('SqlSnapshotChoices.unfavorite')(
    {
      self: this,
    },
    function* (id: SnapshotId) {
      yield* this.sql`DELETE FROM snapshot_favorites WHERE user_id = ${this.userId} AND snapshot_id = ${id}`;
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the user's saved snapshots, newest first.
   */
  get favorites() {
    return this.favoriteRows().pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Array.map(favoriteOf),
      }),
    );
  }

  /**
   * The user's saved search defaults, or the filters' own defaults until they saved some.
   */
  get preferences() {
    return this.preferencesRow().pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Option.match({
          onNone: Function.constant(DEFAULT_SNAPSHOT_PREFERENCES),
          onSome: Struct.get('filters'),
        }),
      }),
    );
  }

  /**
   * Lists the ids of the snapshots the user rejected, newest rejection first.
   */
  get rejections() {
    return this.rejectionRows().pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Array.map(Struct.get('snapshotId')),
      }),
    );
  }

  /**
   * Keeps the snapshot choices of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }
}
