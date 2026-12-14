import { type SnapshotId, SnapshotIdSchema, SnapshotSchema } from '@microeinhundert/studio-image-search';
import { type DateTime, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption, void as run } from 'effect/sql/SqlSchema';

import type { SnapshotCollectionRepository } from '#src/features/snapshots/model/snapshot-collection-repository.ts';
import {
  MAX_COLLECTION_MEMBERS,
  MAX_COLLECTIONS,
  type SnapshotCollection,
  type SnapshotCollectionAddition,
  type SnapshotCollectionAdditionOutcome,
  SnapshotCollectionMemberSchema,
  SnapshotCollectionNameSchema,
  SnapshotCollectionSchema,
  SnapshotMembershipSchema,
  SnapshotMembershipsRequestSchema,
} from '#src/features/snapshots/model/snapshot-collections.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type SnapshotCollectionId, SnapshotCollectionIdSchema, type UserId } from '#src/shared/model/identifiers.ts';

/**
 * What a collection's creation writes: its id, its name and when it was made.
 */
const CreationWriteSchema = Schema.Struct({
  createdAt: Schema.DateTimeUtcFromString,
  id: SnapshotCollectionIdSchema,
  name: SnapshotCollectionNameSchema,
});

/**
 * What a rename writes: the collection's id and its new name.
 */
const RenameWriteSchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
  name: SnapshotCollectionNameSchema,
});

/**
 * What an addition writes: the collection's id, the snapshot's id and record as JSON, and when it was added.
 */
const AdditionWriteSchema = Schema.Struct({
  addedAt: Schema.DateTimeUtcFromString,
  collectionId: SnapshotCollectionIdSchema,
  snapshot: Schema.fromJsonString(SnapshotSchema),
  snapshotId: SnapshotIdSchema,
});

/**
 * A member's row: the finder's record decoded from its JSON column and when it was added.
 */
const MemberRowSchema = Schema.Struct({
  addedAt: SnapshotCollectionMemberSchema.fields.addedAt,
  snapshot: Schema.fromJsonString(SnapshotSchema),
});

/**
 * A request that names one collection: its id.
 */
const CollectionKeySchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
});

/**
 * A request for the newest members of one collection: its id and how many members at most.
 */
const MembersRequestSchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
  limit: Schema.Int,
});

/**
 * The outcome of an addition the collection holds.
 */
const ADDED: SnapshotCollectionAdditionOutcome = 'added';

/**
 * Why an addition kept nothing, by the collection as read after it: one that is none is missing, one that exists is
 * full.
 */
const refusalOf = (collection: Option.Option<SnapshotCollection>): SnapshotCollectionAdditionOutcome => {
  if (Option.isNone(collection)) {
    return 'missing';
  }

  return 'full';
};

/**
 * Keeps one user's snapshot collections in the `snapshot_collections` and `snapshot_collection_members` tables. Each
 * write is keyed by the user, so it reaches no other user's rows, and is one statement, so a repeat changes nothing: a
 * collection is created once under its id, a snapshot joins a collection once, while the collection has room, and
 * keeps the record and time of its first addition, and a rename sets the name. Deleting a collection is one batch that deletes its members and the
 * collection; no statement touches the favorites. Every time is written as the ISO text of
 * `Schema.DateTimeUtcFromString`.
 */
export class SqlSnapshotCollections implements SnapshotCollectionRepository {
  /**
   * Adds a snapshot to a collection of the user while the collection exists and keeps fewer than
   * {@link MAX_COLLECTION_MEMBERS}; a snapshot already in it keeps its first record and time, which the cap never
   * refuses. The checks, the insert and the answer are one statement: it returns the member's snapshot id, or no row
   * for a collection that is none or full.
   */
  readonly addRow = findOneOption({
    execute: ({ addedAt, collectionId, snapshot, snapshotId }: typeof AdditionWriteSchema.Encoded) => {
      return this.sql`INSERT INTO snapshot_collection_members (user_id, collection_id, snapshot_id, snapshot, added_at)
        SELECT ${this.userId}, ${collectionId}, ${snapshotId}, ${snapshot}, ${addedAt}
        WHERE EXISTS (SELECT 1 FROM snapshot_collections WHERE user_id = ${this.userId} AND collection_id = ${collectionId})
          AND ((SELECT COUNT(*) FROM snapshot_collection_members WHERE user_id = ${this.userId} AND collection_id = ${collectionId}) < ${MAX_COLLECTION_MEMBERS}
            OR EXISTS (SELECT 1 FROM snapshot_collection_members WHERE user_id = ${this.userId} AND collection_id = ${collectionId} AND snapshot_id = ${snapshotId}))
        ON CONFLICT (user_id, collection_id, snapshot_id) DO UPDATE SET snapshot_id = excluded.snapshot_id
        RETURNING snapshot_id`;
    },
    Request: AdditionWriteSchema,
    Result: AdditionWriteSchema.mapFields(Struct.pick(['snapshotId'])),
  });

  /**
   * Adds a snapshot to a collection, which keeps the record of its first addition, and answers how it ended: the
   * collection holds the snapshot, or it kept nothing because it is full or none, which a read of the collection tells
   * apart.
   */
  readonly add = Effect.fn('SqlSnapshotCollections.add')(
    {
      self: this,
    },
    function* ({ collectionId, snapshot }: SnapshotCollectionAddition, now: DateTime.Utc) {
      const added = yield* this.addRow({
        addedAt: now,
        collectionId,
        snapshot,
        snapshotId: snapshot.id,
      });

      if (Option.isSome(added)) {
        return ADDED;
      }

      const collection = yield* this.collectionRow({
        id: collectionId,
      });

      return refusalOf(collection);
    },
    Effect.mapError(failure),
  );

  /**
   * Reads one collection of the user with its size, none for one that is none.
   */
  readonly collectionRow = findOneOption({
    execute: ({ id }: typeof CollectionKeySchema.Encoded) => {
      return this.sql`SELECT c.collection_id AS id, c.name, c.created_at, (SELECT COUNT(*) FROM snapshot_collection_members m WHERE m.user_id = c.user_id AND m.collection_id = c.collection_id) AS size
        FROM snapshot_collections c WHERE c.user_id = ${this.userId} AND c.collection_id = ${id}`;
    },
    Request: CollectionKeySchema,
    Result: SnapshotCollectionSchema,
  });

  /**
   * Reads the user's collections, newest first, up to the listing limit.
   */
  readonly collectionRows = findAll({
    execute: () => {
      return this.sql`SELECT c.collection_id AS id, c.name, c.created_at, (SELECT COUNT(*) FROM snapshot_collection_members m WHERE m.user_id = c.user_id AND m.collection_id = c.collection_id) AS size
        FROM snapshot_collections c WHERE c.user_id = ${this.userId} ORDER BY c.created_at DESC, c.collection_id DESC LIMIT ${MAX_COLLECTIONS}`;
    },
    Request: Schema.Void,
    Result: SnapshotCollectionSchema,
  });

  /**
   * Makes a collection while the user keeps fewer than {@link MAX_COLLECTIONS}; one under the same id keeps its name
   * and its time. The count and the insert are one statement.
   */
  readonly createRow = run({
    execute: ({ createdAt, id, name }: typeof CreationWriteSchema.Encoded) => {
      return this.sql`INSERT INTO snapshot_collections (user_id, collection_id, name, created_at)
        SELECT ${this.userId}, ${id}, ${name}, ${createdAt}
        WHERE (SELECT COUNT(*) FROM snapshot_collections WHERE user_id = ${this.userId}) < ${MAX_COLLECTIONS}
        ON CONFLICT (user_id, collection_id) DO NOTHING`;
    },
    Request: CreationWriteSchema,
  });

  /**
   * Makes a collection under an id, answering the collection kept under it, or none when the user keeps the most there
   * may be and the id is new.
   */
  readonly create = Effect.fn('SqlSnapshotCollections.create')(
    {
      self: this,
    },
    function* (id: SnapshotCollectionId, name: string, now: DateTime.Utc) {
      yield* this.createRow({
        createdAt: now,
        id,
        name,
      });

      return yield* this.collectionRow({
        id,
      });
    },
    Effect.mapError(failure),
  );

  readonly database: RecordDatabase;

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Deletes a collection with its members in one batch; the favorites stay.
   */
  readonly delete = Effect.fn('SqlSnapshotCollections.delete')(
    {
      self: this,
    },
    function* (id: SnapshotCollectionId) {
      yield* this.database.atomically([this.sql`DELETE FROM snapshot_collection_members WHERE user_id = ${this.userId} AND collection_id = ${id}`, this.sql`DELETE FROM snapshot_collections WHERE user_id = ${this.userId} AND collection_id = ${id}`]);
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the newest members of a collection of the user, newest first, up to the limit asked for.
   */
  readonly memberRows = findAll({
    execute: ({ id, limit }: typeof MembersRequestSchema.Encoded) => {
      return this.sql`SELECT snapshot, added_at FROM snapshot_collection_members
        WHERE user_id = ${this.userId} AND collection_id = ${id} ORDER BY added_at DESC, snapshot_id DESC LIMIT ${limit}`;
    },
    Request: MembersRequestSchema,
    Result: MemberRowSchema,
  });

  /**
   * Reads a collection with its members, newest first, none for a collection that is none.
   */
  readonly members = Effect.fn('SqlSnapshotCollections.members')(
    {
      self: this,
    },
    function* (id: SnapshotCollectionId, limit: number) {
      const collection = yield* this.collectionRow({
        id,
      });

      const members = yield* this.memberRows({
        id,
        limit,
      });

      return Option.map(collection, (found) => {
        return {
          collection: found,
          members,
        };
      });
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the collections of the user that hold a snapshot, newest addition first.
   */
  readonly membershipRows = findAll({
    execute: ({ snapshotId }: typeof SnapshotMembershipsRequestSchema.Encoded) => {
      return this.sql`SELECT collection_id, snapshot_id FROM snapshot_collection_members
        WHERE user_id = ${this.userId} AND snapshot_id = ${snapshotId} ORDER BY added_at DESC, collection_id`;
    },
    Request: SnapshotMembershipsRequestSchema,
    Result: SnapshotMembershipSchema,
  });

  /**
   * Reads the collections that hold a snapshot, by collection and snapshot.
   */
  readonly memberships = Effect.fn('SqlSnapshotCollections.memberships')(
    {
      self: this,
    },
    function* (snapshotId: SnapshotId) {
      return yield* this.membershipRows({
        snapshotId,
      });
    },
    Effect.mapError(failure),
  );

  /**
   * Removes a snapshot from one collection; the other collections and the favorites keep it.
   */
  readonly remove = Effect.fn('SqlSnapshotCollections.remove')(
    {
      self: this,
    },
    function* (collectionId: SnapshotCollectionId, snapshotId: SnapshotId) {
      yield* this.sql`DELETE FROM snapshot_collection_members WHERE user_id = ${this.userId} AND collection_id = ${collectionId} AND snapshot_id = ${snapshotId}`;
    },
    Effect.mapError(failure),
  );

  /**
   * Sets the name of a collection of the user, reading it back, or none for one that is none.
   */
  readonly renameRow = findOneOption({
    execute: ({ id, name }: typeof RenameWriteSchema.Encoded) => {
      return this.sql`UPDATE snapshot_collections SET name = ${name} WHERE user_id = ${this.userId} AND collection_id = ${id} RETURNING collection_id`;
    },
    Request: RenameWriteSchema,
    Result: Schema.Struct({
      collectionId: SnapshotCollectionIdSchema,
    }),
  });

  /**
   * Renames a collection, answering it, or none for a collection that is none.
   */
  readonly rename = Effect.fn('SqlSnapshotCollections.rename')(
    {
      self: this,
    },
    function* (id: SnapshotCollectionId, name: string) {
      const renamed = yield* this.renameRow({
        id,
        name,
      });

      if (Option.isNone(renamed)) {
        return Option.none<SnapshotCollection>();
      }

      return yield* this.collectionRow({
        id,
      });
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the user's collections, newest first.
   */
  get list() {
    return this.collectionRows().pipe(Effect.mapError(failure), Effect.withSpan('SqlSnapshotCollections.list'));
  }

  /**
   * Keeps the snapshot collections of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.database = database;
    this.sql = database.sql;
    this.userId = userId;
  }
}
