import { SnapshotIdSchema, SnapshotSchema } from '@microeinhundert/studio-image-search';
import { Schema } from 'effect';

import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The most characters of a collection's name.
 */
export const MAX_COLLECTION_NAME_LENGTH = 80;

/**
 * The most collections a person keeps, which the collections page lists in full: a creation past it is refused.
 */
export const MAX_COLLECTIONS = 200;

/**
 * The most snapshots a collection keeps, which its page lists in full: adding another past it is refused.
 */
export const MAX_COLLECTION_MEMBERS = 500;

/**
 * How an addition to a collection ended: the collection holds the snapshot (`added`, also when it held it before), it
 * keeps {@link MAX_COLLECTION_MEMBERS} others (`full`), or it is none (`missing`).
 */
export type SnapshotCollectionAdditionOutcome = 'added' | 'full' | 'missing';

/**
 * A collection's name: one to {@link MAX_COLLECTION_NAME_LENGTH} characters, without space around it.
 */
export const SnapshotCollectionNameSchema = Schema.Trim.check(
  Schema.isMinLength(1, {
    message: 'Name the collection',
  }),
  Schema.isMaxLength(MAX_COLLECTION_NAME_LENGTH, {
    message: `A name is at most ${MAX_COLLECTION_NAME_LENGTH} characters`,
  }),
);

/**
 * A collection a person made: its id, its name, when it was made and how many snapshots it holds.
 */
export const SnapshotCollectionSchema = Schema.Struct({
  createdAt: Schema.DateTimeUtcFromString,
  id: SnapshotCollectionIdSchema,
  name: SnapshotCollectionNameSchema,
  size: Schema.Int,
});

/**
 * A collection, as {@link SnapshotCollectionSchema} decodes it.
 */
export type SnapshotCollection = typeof SnapshotCollectionSchema.Type;

/**
 * The collections, newest first.
 */
export const SnapshotCollectionsSchema = Schema.Struct({
  collections: Schema.Array(SnapshotCollectionSchema),
});

/**
 * A snapshot in a collection: the finder's own record of it, which holds the attribution and the thumbnail's address
 * but no bytes, and when it was added.
 */
export const SnapshotCollectionMemberSchema = Schema.Struct({
  addedAt: Schema.DateTimeUtcFromString,
  snapshot: SnapshotSchema,
});

/**
 * A collection with its snapshots, newest first.
 */
export const SnapshotCollectionMembersSchema = Schema.Struct({
  collection: SnapshotCollectionSchema,
  members: Schema.Array(SnapshotCollectionMemberSchema),
});

/**
 * What a request that names one collection takes: its id.
 */
export const SnapshotCollectionRequestSchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
});

/**
 * What creating or renaming a collection takes: its id and its name.
 */
export const SnapshotCollectionNamingSchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
  name: SnapshotCollectionNameSchema,
});

/**
 * That a snapshot is in a collection: the collection's id and the snapshot's.
 */
export const SnapshotMembershipSchema = Schema.Struct({
  collectionId: SnapshotCollectionIdSchema,
  snapshotId: SnapshotIdSchema,
});

/**
 * That a snapshot is in a collection, as {@link SnapshotMembershipSchema} decodes it.
 */
export type SnapshotMembership = typeof SnapshotMembershipSchema.Type;

/**
 * What a request for the collections a snapshot is in takes: the snapshot's id.
 */
export const SnapshotMembershipsRequestSchema = Schema.Struct({
  snapshotId: SnapshotIdSchema,
});

/**
 * The collections a snapshot is in, by collection and snapshot, at most {@link MAX_COLLECTIONS}.
 */
export const SnapshotMembershipsSchema = Schema.Struct({
  memberships: Schema.Array(SnapshotMembershipSchema),
});

/**
 * What adding a snapshot to a collection takes: the collection's id and the finder's record of the snapshot.
 */
export const SnapshotCollectionAdditionSchema = Schema.Struct({
  collectionId: SnapshotCollectionIdSchema,
  snapshot: SnapshotSchema,
});

/**
 * What adding a snapshot to a collection takes, as {@link SnapshotCollectionAdditionSchema} decodes it.
 */
export type SnapshotCollectionAddition = typeof SnapshotCollectionAdditionSchema.Type;
