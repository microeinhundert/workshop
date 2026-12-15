import { type Snapshot, type SnapshotId, SnapshotIdSchema, SnapshotSchema } from '@microeinhundert/studio-image-search';
import { Array, DateTime, Effect, Function, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption, void as run } from 'effect/sql/SqlSchema';

import { favoriteOf, FavoriteRowSchema } from '#src/features/snapshots/api/snapshot-favorite-rows.ts';
import { RejectionStateRowSchema, RejectionWriteSchema } from '#src/features/snapshots/api/snapshot-rejection-rows.ts';
import type { SnapshotChoiceRepository } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import {
  DEFAULT_SNAPSHOT_PREFERENCES,
  MAX_FAVORITES,
  MAX_REJECTIONS,
  type SnapshotAssessment,
  SnapshotNotesSchema,
  type SnapshotPreferences,
  SnapshotPreferencesSchema,
  SnapshotRatingSchema,
  type SnapshotRejectionChoice,
  UNDONE_REJECTION_KEPT,
} from '#src/features/snapshots/model/snapshot-choices.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';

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
 * What a save of the search defaults writes: the filters as JSON and the time of the save.
 */
const PreferencesWriteSchema = Schema.Struct({
  filters: Schema.fromJsonString(SnapshotPreferencesSchema),
  savedAt: Schema.DateTimeUtcFromString,
});

/**
 * A row that holds only a snapshot id.
 */
const IdRowSchema = Schema.Struct({
  snapshotId: SnapshotIdSchema,
});

/**
 * A row that holds a count.
 */
const CountRowSchema = Schema.Struct({
  count: Schema.Int,
});

/**
 * A row that holds a user's saved search defaults as JSON.
 */
const PreferencesRowSchema = Schema.Struct({
  filters: PreferencesWriteSchema.fields.filters,
});

/**
 * Keeps one user's snapshot choices in the `snapshot_favorites`, `snapshot_rejections` and `snapshot_preferences`
 * tables. Each write is one statement keyed by the user and the snapshot id, so it is idempotent and a repeated or
 * interrupted save leaves one consistent row: a favorite is an upsert that refreshes the record and the licence check
 * and keeps its first save time, its rating and its notes; a rejection or its undo is an upsert that the later press
 * wins, after a delete of the taken-back rejections it forgets. Every time is written as the ISO text of
 * `Schema.DateTimeUtcFromString`.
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
   * Saves a snapshot as a favorite while the user keeps fewer than {@link MAX_FAVORITES}, or refreshes the record and
   * the licence check of one already saved, which the cap never refuses. The count, the insert and the answer are one
   * statement: it returns the id of the favorite it saved, or no row when the cap refused it.
   */
  readonly saveFavorite = findOneOption({
    execute: ({ checkedAt, id, snapshot }: typeof FavoriteWriteSchema.Encoded) => {
      return this.sql`INSERT INTO snapshot_favorites (user_id, snapshot_id, snapshot, licence_checked_at, saved_at)
        SELECT ${this.userId}, ${id}, ${snapshot}, ${checkedAt}, ${checkedAt}
        WHERE (SELECT COUNT(*) FROM snapshot_favorites WHERE user_id = ${this.userId}) < ${MAX_FAVORITES}
          OR EXISTS (SELECT 1 FROM snapshot_favorites WHERE user_id = ${this.userId} AND snapshot_id = ${id})
        ON CONFLICT (user_id, snapshot_id) DO UPDATE SET snapshot = excluded.snapshot, licence_checked_at = excluded.licence_checked_at
        RETURNING snapshot_id`;
    },
    Request: FavoriteWriteSchema,
    Result: Schema.Struct({
      snapshotId: SnapshotIdSchema,
    }),
  });

  /**
   * Saves a snapshot as a favorite and answers whether it is saved: one already saved keeps its first save time, its
   * rating and its notes, and a new one is not saved while the user keeps the most there may be.
   */
  readonly favorite = Effect.fn('SqlSnapshotChoices.favorite')(
    {
      self: this,
    },
    function* (snapshot: Snapshot, now: DateTime.Utc) {
      const saved = yield* this.saveFavorite({
        checkedAt: now,
        id: snapshot.id,
        snapshot,
      });

      return Option.isSome(saved);
    },
    Effect.mapError(failure),
  );

  /**
   * Counts the user's saved snapshots.
   */
  readonly favoriteCountRow = findOneOption({
    execute: () => {
      return this.sql`SELECT COUNT(*) AS count FROM snapshot_favorites WHERE user_id = ${this.userId}`;
    },
    Request: Schema.Void,
    Result: CountRowSchema,
  });

  /**
   * Reads the user's saved snapshots, newest first, up to the limit asked for.
   */
  readonly favoriteRows = findAll({
    execute: (limit: number) => {
      return this.sql`SELECT snapshot, licence_checked_at, rating, notes, saved_at FROM snapshot_favorites
        WHERE user_id = ${this.userId} ORDER BY saved_at DESC, snapshot_id DESC LIMIT ${limit}`;
    },
    Request: Schema.Int,
    Result: FavoriteRowSchema,
  });

  /**
   * Reads the user's newest saved snapshots, up to the limit, with how many they saved in all.
   */
  readonly newestFavorites = Effect.fn('SqlSnapshotChoices.newestFavorites')(
    {
      self: this,
    },
    function* (limit: number) {
      const rows = yield* this.favoriteRows(limit);
      const counted = yield* this.favoriteCountRow();

      return {
        count: Option.match(counted, {
          onNone: Function.constant(0),
          onSome: Struct.get('count'),
        }),
        favorites: Array.map(rows, favoriteOf),
      };
    },
    Effect.mapError(failure),
  );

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

  /**
   * Reads the user's rejected snapshot ids, newest rejection first, up to the most a user keeps.
   */
  readonly rejectionRows = findAll({
    execute: () => {
      return this.sql`SELECT snapshot_id FROM snapshot_rejections WHERE user_id = ${this.userId} AND rejected = 1
        ORDER BY chosen_at DESC, snapshot_id LIMIT ${MAX_REJECTIONS}`;
    },
    Request: Schema.Void,
    Result: IdRowSchema,
  });

  /**
   * Replaces the search defaults of the user.
   */
  readonly savePreferencesRow = run({
    execute: ({ filters, savedAt }: typeof PreferencesWriteSchema.Encoded) => {
      return this.sql`INSERT INTO snapshot_preferences (user_id, filters, saved_at) VALUES (${this.userId}, ${filters}, ${savedAt})
        ON CONFLICT (user_id) DO UPDATE SET filters = excluded.filters, saved_at = excluded.saved_at`;
    },
    Request: PreferencesWriteSchema,
  });

  /**
   * Saves the search defaults of the user, replacing the ones saved before.
   */
  readonly savePreferences = Effect.fn('SqlSnapshotChoices.savePreferences')(
    {
      self: this,
    },
    function* (filters: SnapshotPreferences, savedAt: DateTime.Utc) {
      yield* this.savePreferencesRow({
        filters,
        savedAt,
      });
    },
    Effect.mapError(failure),
  );

  /**
   * Saves the choice to reject a snapshot or to take its rejection back, which the later press wins: the row keeps the
   * time of the press it holds, and a choice made before it changes nothing, so the saves of the two issuers of a
   * choice leave the same row in whatever order they arrive, and a repeat changes nothing. A rejection of a snapshot
   * that is not rejected yet is kept only while the user keeps fewer than {@link MAX_REJECTIONS} rejected snapshots,
   * rows of taken-back rejections not counted, and the row of a taken-back rejection of a snapshot without a row only
   * while the user keeps fewer than {@link MAX_REJECTIONS} such rows; a press the row already outlasts passes
   * the limits, since it changes nothing. The count, the write and the answer are one statement: it returns whether
   * the snapshot is rejected as the row now holds it, or no row when a limit refused it.
   */
  readonly saveRejection = findOneOption({
    execute: ({ chosenAt, id, rejected }: typeof RejectionWriteSchema.Encoded) => {
      return this.sql`INSERT INTO snapshot_rejections (user_id, snapshot_id, rejected, chosen_at)
        SELECT ${this.userId}, ${id}, ${rejected}, ${chosenAt}
        WHERE (${rejected} = 0 AND (
            EXISTS (SELECT 1 FROM snapshot_rejections WHERE user_id = ${this.userId} AND snapshot_id = ${id})
            OR (SELECT COUNT(*) FROM snapshot_rejections WHERE user_id = ${this.userId} AND rejected = 0) < ${MAX_REJECTIONS}
          ))
          OR (${rejected} = 1 AND (
            (SELECT COUNT(*) FROM snapshot_rejections WHERE user_id = ${this.userId} AND rejected = 1) < ${MAX_REJECTIONS}
            OR EXISTS (SELECT 1 FROM snapshot_rejections WHERE user_id = ${this.userId} AND snapshot_id = ${id} AND rejected = 1)
          ))
          OR EXISTS (SELECT 1 FROM snapshot_rejections WHERE user_id = ${this.userId} AND snapshot_id = ${id} AND chosen_at >= ${chosenAt})
        ON CONFLICT (user_id, snapshot_id) DO UPDATE SET
          rejected = CASE WHEN excluded.chosen_at > snapshot_rejections.chosen_at THEN excluded.rejected ELSE snapshot_rejections.rejected END,
          chosen_at = max(excluded.chosen_at, snapshot_rejections.chosen_at)
        RETURNING rejected`;
    },
    Request: RejectionWriteSchema,
    Result: RejectionStateRowSchema,
  });

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Rejects a snapshot, or takes its rejection back, as of the time of the press, answering whether the snapshot is
   * rejected as the save left it, or none when the cap refused a new row. The user's taken-back rejections pressed more
   * than {@link UNDONE_REJECTION_KEPT} before the given time are forgotten first, so they hold no room.
   */
  readonly setRejection = Effect.fn('SqlSnapshotChoices.setRejection')(
    {
      self: this,
    },
    function* ({ chosenAt, id, isRejected }: SnapshotRejectionChoice, now: DateTime.Utc) {
      const forgottenBefore = DateTime.formatIso(DateTime.subtractDuration(now, UNDONE_REJECTION_KEPT));
      yield* this.sql`DELETE FROM snapshot_rejections WHERE user_id = ${this.userId} AND rejected = 0 AND chosen_at < ${forgottenBefore}`;

      const saved = yield* this.saveRejection({
        chosenAt,
        id,
        rejected: isRejected,
      });

      return Option.map(saved, Struct.get('rejected'));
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
  get listFavorites() {
    return this.favoriteRows(MAX_FAVORITES).pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Array.map(favoriteOf),
      }),
      Effect.withSpan('SqlSnapshotChoices.listFavorites'),
    );
  }

  /**
   * Lists the ids of the snapshots the user rejected, newest rejection first.
   */
  get listRejections() {
    return this.rejectionRows().pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Array.map(Struct.get('snapshotId')),
      }),
      Effect.withSpan('SqlSnapshotChoices.listRejections'),
    );
  }

  /**
   * The user's saved search defaults, or the filters' own defaults until they saved some.
   */
  get readPreferences() {
    return this.preferencesRow().pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Option.match({
          onNone: Function.constant(DEFAULT_SNAPSHOT_PREFERENCES),
          onSome: Struct.get('filters'),
        }),
      }),
      Effect.withSpan('SqlSnapshotChoices.readPreferences'),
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
