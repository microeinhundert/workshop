import { plainView } from '#src/app/views/linked-view.ts';
import {
  AddToSnapshotCollection,
  CreateSnapshotCollection,
  DeleteSnapshotCollection,
  ListSnapshotCollectionMembers,
  ListSnapshotCollections,
  ListSnapshotMemberships,
  RemoveFromSnapshotCollection,
  RenameSnapshotCollection,
} from '#src/shared/model/rpc/snapshot-collection-rpcs.ts';

/**
 * The snapshot collections' queries and commands an inbound adapter answers, by facade operation, with the view it
 * answers with, which links nowhere.
 */
export const SNAPSHOT_COLLECTION_VIEWS = {
  addToSnapshotCollection: plainView({
    input: AddToSnapshotCollection.payloadSchema,
    run: (studio, input) => {
      return studio.addToSnapshotCollection(input);
    },
  }),
  createSnapshotCollection: plainView({
    input: CreateSnapshotCollection.payloadSchema,
    run: (studio, input) => {
      return studio.createSnapshotCollection(input.id, input.name);
    },
  }),
  deleteSnapshotCollection: plainView({
    input: DeleteSnapshotCollection.payloadSchema,
    run: (studio, input) => {
      return studio.deleteSnapshotCollection(input.id);
    },
  }),
  listSnapshotCollectionMembers: plainView({
    input: ListSnapshotCollectionMembers.payloadSchema,
    run: (studio, input) => {
      return studio.listSnapshotCollectionMembers(input.id);
    },
  }),
  listSnapshotCollections: plainView({
    input: ListSnapshotCollections.payloadSchema,
    run: (studio) => {
      return studio.listSnapshotCollections();
    },
  }),
  listSnapshotMemberships: plainView({
    input: ListSnapshotMemberships.payloadSchema,
    run: (studio, input) => {
      return studio.listSnapshotMemberships(input.snapshotId);
    },
  }),
  removeFromSnapshotCollection: plainView({
    input: RemoveFromSnapshotCollection.payloadSchema,
    run: (studio, input) => {
      return studio.removeFromSnapshotCollection(input);
    },
  }),
  renameSnapshotCollection: plainView({
    input: RenameSnapshotCollection.payloadSchema,
    run: (studio, input) => {
      return studio.renameSnapshotCollection(input.id, input.name);
    },
  }),
};
